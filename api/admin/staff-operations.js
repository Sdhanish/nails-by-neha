// dhanish — 31-12-2026: Authenticated Admin Staff Operations API (/api/admin/staff-operations)
// Handles:
//   - resource=assignments (staff_services: manage_services RBAC)
//   - resource=schedules   (staff_schedules 7-day IST weekly hours: manage_staff_schedules RBAC)
//   - resource=time-off    (staff_time_off with non-destructive appointment conflict check: manage_staff_schedules RBAC)
//   - resource=holidays    (studio_holidays full/partial closures: manage_staff_schedules RBAC)

import { createClient } from '@supabase/supabase-js';
import { requirePermission } from '../_lib/auth.js';
import { checkRateLimit, readJsonBody, sendJson } from '../_lib/gemini.js';
import { MANAGER_PERMISSIONS } from '../../src/utils/rbac.js';

const MAX_BODY_BYTES = 16 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const DATE_YYYYMMDD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getServerSupabaseClient(env = process.env) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function parseQuery(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try {
    const u = new URL(req.url || '/', 'http://localhost');
    return Object.fromEntries(u.searchParams.entries());
  } catch {
    return {};
  }
}

function timeToMinutes(hhmm) {
  if (typeof hhmm !== 'string' || !TIME_HHMM_REGEX.test(hhmm.trim())) return null;
  const [h, m] = hhmm.trim().split(':').map(Number);
  return h * 60 + m;
}

function rangesOverlap(aStartMs, aEndMs, bStartMs, bEndMs) {
  return aStartMs < bEndMs && aEndMs > bStartMs;
}

export async function adminStaffOperationsHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const permFn = deps.requirePermission || requirePermission;
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;

  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PUT, PATCH, DELETE');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Method not allowed.' });
  }

  const rl = rateLimitFn(req, { key: 'admin-staff-ops', limit: 60, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many requests.' });
  }

  const query = parseQuery(req);
  const resource = String(query.resource || '').trim().toLowerCase();

  // =========================================================================
  // 1. STAFF-SERVICE ASSIGNMENTS (public.staff_services)
  // =========================================================================
  if (resource === 'assignments') {
    const auth = await permFn(req, res, MANAGER_PERMISSIONS.MANAGE_SERVICES, { supabaseAdmin });
    if (!auth.ok) return;

    if (req.method === 'POST') {
      const parsed = await readJsonBody(req, MAX_BODY_BYTES);
      if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });
      const body = parsed.data || {};
      const staffId = typeof body.staffId === 'string' ? body.staffId.trim() : '';
      const serviceId = typeof body.serviceId === 'string' ? body.serviceId.trim() : '';

      if (!UUID_REGEX.test(staffId) || !UUID_REGEX.test(serviceId)) {
        return sendJson(res, 400, { error: 'INVALID_IDS', message: 'Valid staffId and serviceId UUIDs are required.' });
      }

      const [staffRes, svcRes] = await Promise.all([
        supabaseAdmin.from('staff_members').select('id, display_name, is_active').eq('id', staffId).maybeSingle(),
        supabaseAdmin.from('services').select('id, name, is_active').eq('id', serviceId).maybeSingle(),
      ]);

      if (!staffRes.data) return sendJson(res, 404, { error: 'STAFF_NOT_FOUND', message: 'Staff member not found.' });
      if (!staffRes.data.is_active) {
        return sendJson(res, 400, { error: 'STAFF_INACTIVE', message: 'Cannot assign services to an inactive staff member.' });
      }
      if (!svcRes.data) return sendJson(res, 404, { error: 'SERVICE_NOT_FOUND', message: 'Service not found.' });
      if (!svcRes.data.is_active) {
        return sendJson(res, 400, { error: 'SERVICE_INACTIVE', message: 'Cannot assign an inactive/archived service.' });
      }

      const { error: insErr } = await supabaseAdmin
        .from('staff_services')
        .insert({ staff_id: staffId, service_id: serviceId });

      if (insErr) {
        const isDup = insErr.code === '23505' || String(insErr.message || '').toLowerCase().includes('duplicate');
        return sendJson(res, isDup ? 409 : 500, {
          error: isDup ? 'DUPLICATE_ASSIGNMENT' : 'ASSIGNMENT_FAILED',
          message: isDup ? 'Service is already assigned to this staff member.' : 'Could not assign service.',
        });
      }

      await supabaseAdmin.from('audit_logs').insert({
        actor_id: auth.user.id,
        actor_role: auth.profile.role,
        action: 'admin.staff_service_assigned',
        entity_type: 'staff_services',
        entity_id: `${staffId}:${serviceId}`,
        before_state: null,
        after_state: { staff_id: staffId, service_id: serviceId },
      });

      return sendJson(res, 201, { assigned: true, staffId, serviceId });
    }

    if (req.method === 'DELETE') {
      const staffId = String(query.staffId || '').trim();
      const serviceId = String(query.serviceId || '').trim();
      if (!UUID_REGEX.test(staffId) || !UUID_REGEX.test(serviceId)) {
        return sendJson(res, 400, { error: 'INVALID_IDS', message: 'Valid staffId and serviceId UUIDs are required.' });
      }

      const { error: delErr } = await supabaseAdmin
        .from('staff_services')
        .delete()
        .eq('staff_id', staffId)
        .eq('service_id', serviceId);

      if (delErr) return sendJson(res, 500, { error: 'UNASSIGN_FAILED', message: 'Could not remove assignment.' });

      await supabaseAdmin.from('audit_logs').insert({
        actor_id: auth.user.id,
        actor_role: auth.profile.role,
        action: 'admin.staff_service_unassigned',
        entity_type: 'staff_services',
        entity_id: `${staffId}:${serviceId}`,
        before_state: { staff_id: staffId, service_id: serviceId },
        after_state: null,
      });

      return sendJson(res, 200, { removed: true, staffId, serviceId });
    }

    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST or DELETE for assignments.' });
  }

  // All remaining resources require MANAGE_STAFF_SCHEDULES
  const auth = await permFn(req, res, MANAGER_PERMISSIONS.MANAGE_STAFF_SCHEDULES, { supabaseAdmin });
  if (!auth.ok) return;

  // =========================================================================
  // 2. WEEKLY STAFF SCHEDULES (public.staff_schedules — 1 window/day IST)
  // =========================================================================
  if (resource === 'schedules') {
    if (req.method !== 'PUT') {
      return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use PUT to save weekly schedules.' });
    }

    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });

    const body = parsed.data || {};
    const staffId = typeof body.staffId === 'string' ? body.staffId.trim() : '';
    const days = body.days;

    if (!UUID_REGEX.test(staffId)) {
      return sendJson(res, 400, { error: 'INVALID_STAFF_ID', message: 'Valid staffId UUID is required.' });
    }
    if (!Array.isArray(days) || days.length === 0 || days.length > 7) {
      return sendJson(res, 400, { error: 'INVALID_SCHEDULE', message: 'Provide 1 to 7 weekday schedule entries.' });
    }

    const { data: staff } = await supabaseAdmin.from('staff_members').select('id').eq('id', staffId).maybeSingle();
    if (!staff) return sendJson(res, 404, { error: 'STAFF_NOT_FOUND', message: 'Staff member not found.' });

    const seenDays = new Set();
    const rowsToUpsert = [];

    for (const d of days) {
      const dow = Number(d?.dayOfWeek);
      if (!Number.isInteger(dow) || dow < 0 || dow > 6) {
        return sendJson(res, 400, { error: 'INVALID_WEEKDAY', message: 'dayOfWeek must be an integer between 0 (Sun) and 6 (Sat).' });
      }
      if (seenDays.has(dow)) {
        return sendJson(res, 400, { error: 'DUPLICATE_WEEKDAY', message: `Duplicate schedule entry for weekday ${dow}.` });
      }
      seenDays.add(dow);

      const isWorking = Boolean(d.isWorking);
      const startTime = isWorking ? String(d.startTime || '').trim() : String(d.startTime || '10:00').trim();
      const endTime = isWorking ? String(d.endTime || '').trim() : String(d.endTime || '18:00').trim();
      const startMin = timeToMinutes(startTime);
      const endMin = timeToMinutes(endTime);

      if (startMin === null || endMin === null || endMin <= startMin) {
        return sendJson(res, 400, {
          error: 'INVALID_TIME_RANGE',
          message: `Weekday ${dow} must have valid HH:MM times with endTime after startTime.`,
        });
      }

      rowsToUpsert.push({
        staff_id: staffId,
        day_of_week: dow,
        start_time: startTime.slice(0, 5),
        end_time: endTime.slice(0, 5),
        is_working: isWorking,
      });
    }

    const { error: upsertErr } = await supabaseAdmin
      .from('staff_schedules')
      .upsert(rowsToUpsert, { onConflict: 'staff_id,day_of_week' });

    if (upsertErr) {
      return sendJson(res, 500, { error: 'SCHEDULE_SAVE_FAILED', message: 'Could not save weekly schedule.' });
    }

    await supabaseAdmin.from('audit_logs').insert({
      actor_id: auth.user.id,
      actor_role: auth.profile.role,
      action: 'admin.staff_schedule_updated',
      entity_type: 'staff_schedules',
      entity_id: staffId,
      before_state: null,
      after_state: { days_updated: rowsToUpsert.length },
    });

    return sendJson(res, 200, { saved: true, staffId, daysUpdated: rowsToUpsert.length });
  }

  // =========================================================================
  // 3. STAFF TIME-OFF (public.staff_time_off — non-destructive conflict check)
  // =========================================================================
  if (resource === 'time-off') {
    if (req.method === 'POST') {
      const parsed = await readJsonBody(req, MAX_BODY_BYTES);
      if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });

      const body = parsed.data || {};
      const staffId = typeof body.staffId === 'string' ? body.staffId.trim() : '';
      const startAt = typeof body.startAt === 'string' ? body.startAt.trim() : '';
      const endAt = typeof body.endAt === 'string' ? body.endAt.trim() : '';
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 240) || null : null;
      const acknowledgeConflicts = Boolean(body.acknowledgeConflicts);

      if (!UUID_REGEX.test(staffId)) {
        return sendJson(res, 400, { error: 'INVALID_STAFF_ID', message: 'Valid staffId UUID is required.' });
      }
      const startMs = Date.parse(startAt);
      const endMs = Date.parse(endAt);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        return sendJson(res, 400, { error: 'INVALID_DATE_RANGE', message: 'Valid ISO startAt and endAt with endAt > startAt are required.' });
      }

      const { data: staff } = await supabaseAdmin.from('staff_members').select('id').eq('id', staffId).maybeSingle();
      if (!staff) return sendJson(res, 404, { error: 'STAFF_NOT_FOUND', message: 'Staff member not found.' });

      // Check overlapping existing time-off
      const { data: existingTimeOff } = await supabaseAdmin
        .from('staff_time_off')
        .select('id, start_at, end_at, reason')
        .eq('staff_id', staffId);

      const overlappingTimeOff = (existingTimeOff || []).find((t) =>
        rangesOverlap(startMs, endMs, Date.parse(t.start_at), Date.parse(t.end_at))
      );
      if (overlappingTimeOff) {
        return sendJson(res, 409, {
          error: 'TIME_OFF_OVERLAP',
          message: 'This time-off overlaps an existing time-off entry for this staff member.',
        });
      }

      // Check conflicting active appointments — NEVER silently cancel/reschedule them!
      const { data: activeAppts } = await supabaseAdmin
        .from('appointments')
        .select('id, booking_number, start_at, end_at, buffer_end_at, status')
        .eq('staff_id', staffId)
        .in('status', ['pending_payment', 'confirmed']);

      const conflicts = (activeAppts || []).filter((a) =>
        rangesOverlap(startMs, endMs, Date.parse(a.start_at), Date.parse(a.buffer_end_at || a.end_at))
      );

      if (conflicts.length > 0 && !acknowledgeConflicts) {
        return sendJson(res, 409, {
          error: 'APPOINTMENT_CONFLICT',
          message: `This time-off overlaps ${conflicts.length} existing active appointment(s). Review and reschedule/cancel them manually or confirm acknowledging the conflict.`,
          conflicts: conflicts.map((c) => ({
            id: c.id,
            bookingNumber: c.booking_number,
            startAt: c.start_at,
            endAt: c.end_at,
            status: c.status,
          })),
        });
      }

      const { data: created, error: insErr } = await supabaseAdmin
        .from('staff_time_off')
        .insert({
          staff_id: staffId,
          start_at: new Date(startMs).toISOString(),
          end_at: new Date(endMs).toISOString(),
          reason,
          created_by: auth.user.id,
        })
        .select('id, staff_id, start_at, end_at, reason, created_at')
        .single();

      if (insErr || !created) {
        return sendJson(res, 500, { error: 'TIME_OFF_CREATE_FAILED', message: 'Could not create time-off record.' });
      }

      await supabaseAdmin.from('audit_logs').insert({
        actor_id: auth.user.id,
        actor_role: auth.profile.role,
        action: 'admin.staff_time_off_created',
        entity_type: 'staff_time_off',
        entity_id: created.id,
        before_state: null,
        after_state: { staff_id: staffId, start_at: created.start_at, end_at: created.end_at, conflict_count: conflicts.length },
      });

      return sendJson(res, 201, {
        timeOff: {
          id: created.id,
          staffId: created.staff_id,
          startAt: created.start_at,
          endAt: created.end_at,
          reason: created.reason || '',
          createdAt: created.created_at,
        },
      });
    }

    if (req.method === 'DELETE') {
      const id = String(query.id || '').trim();
      if (!UUID_REGEX.test(id)) {
        return sendJson(res, 400, { error: 'INVALID_TIME_OFF_ID', message: 'Valid time-off id UUID is required.' });
      }

      const { data: existing } = await supabaseAdmin
        .from('staff_time_off')
        .select('id, staff_id, start_at, end_at')
        .eq('id', id)
        .maybeSingle();

      if (!existing) return sendJson(res, 404, { error: 'TIME_OFF_NOT_FOUND', message: 'Time-off record not found.' });

      const { error: delErr } = await supabaseAdmin.from('staff_time_off').delete().eq('id', id);
      if (delErr) return sendJson(res, 500, { error: 'TIME_OFF_DELETE_FAILED', message: 'Could not remove time-off.' });

      await supabaseAdmin.from('audit_logs').insert({
        actor_id: auth.user.id,
        actor_role: auth.profile.role,
        action: 'admin.staff_time_off_cancelled',
        entity_type: 'staff_time_off',
        entity_id: id,
        before_state: { staff_id: existing.staff_id, start_at: existing.start_at, end_at: existing.end_at },
        after_state: null,
      });

      return sendJson(res, 200, { deleted: true, id });
    }

    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST or DELETE for time-off.' });
  }

  // =========================================================================
  // 4. STUDIO HOLIDAYS & PARTIAL CLOSURES (public.studio_holidays)
  // =========================================================================
  if (resource === 'holidays') {
    if (req.method === 'GET') {
      const { data: rows, error: listErr } = await supabaseAdmin
        .from('studio_holidays')
        .select('id, holiday_date, name, is_full_day, start_time, end_time, created_at, updated_at')
        .order('holiday_date', { ascending: true });

      if (listErr) return sendJson(res, 500, { error: 'HOLIDAYS_LIST_FAILED', message: 'Unable to load studio holidays.' });

      return sendJson(res, 200, {
        holidays: (rows || []).map((h) => ({
          id: h.id,
          holidayDate: h.holiday_date,
          name: h.name,
          isFullDay: Boolean(h.is_full_day),
          startTime: h.start_time ? String(h.start_time).slice(0, 5) : null,
          endTime: h.end_time ? String(h.end_time).slice(0, 5) : null,
          createdAt: h.created_at,
        })),
      });
    }

    if (req.method === 'POST') {
      const parsed = await readJsonBody(req, MAX_BODY_BYTES);
      if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });

      const body = parsed.data || {};
      const holidayDate = typeof body.holidayDate === 'string' ? body.holidayDate.trim() : '';
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const isFullDay = body.isFullDay !== false;

      if (!DATE_YYYYMMDD_REGEX.test(holidayDate)) {
        return sendJson(res, 400, { error: 'INVALID_HOLIDAY_DATE', message: 'holidayDate must be in YYYY-MM-DD format.' });
      }
      if (name.length < 2 || name.length > 120) {
        return sendJson(res, 400, { error: 'INVALID_HOLIDAY_NAME', message: 'Holiday name must be 2–120 characters.' });
      }

      let startTime = null;
      let endTime = null;
      if (!isFullDay) {
        startTime = typeof body.startTime === 'string' ? body.startTime.trim().slice(0, 5) : '';
        endTime = typeof body.endTime === 'string' ? body.endTime.trim().slice(0, 5) : '';
        const sMin = timeToMinutes(startTime);
        const eMin = timeToMinutes(endTime);
        if (sMin === null || eMin === null || eMin <= sMin) {
          return sendJson(res, 400, {
            error: 'INVALID_TIME_RANGE',
            message: 'Partial-day closures require valid HH:MM startTime and endTime with endTime > startTime.',
          });
        }
      }

      const { data: created, error: insErr } = await supabaseAdmin
        .from('studio_holidays')
        .insert({
          holiday_date: holidayDate,
          name,
          is_full_day: isFullDay,
          start_time: startTime,
          end_time: endTime,
          created_by: auth.user.id,
        })
        .select('id, holiday_date, name, is_full_day, start_time, end_time, created_at')
        .single();

      if (insErr || !created) {
        const isDup = insErr?.code === '23505' || String(insErr?.message || '').toLowerCase().includes('duplicate');
        return sendJson(res, isDup ? 409 : 500, {
          error: isDup ? 'DUPLICATE_HOLIDAY' : 'HOLIDAY_CREATE_FAILED',
          message: isDup ? 'A holiday or closure already exists for that date.' : 'Could not create studio holiday.',
        });
      }

      await supabaseAdmin.from('audit_logs').insert({
        actor_id: auth.user.id,
        actor_role: auth.profile.role,
        action: 'admin.studio_holiday_created',
        entity_type: 'studio_holidays',
        entity_id: created.id,
        before_state: null,
        after_state: { holiday_date: created.holiday_date, name: created.name, is_full_day: created.is_full_day },
      });

      return sendJson(res, 201, {
        holiday: {
          id: created.id,
          holidayDate: created.holiday_date,
          name: created.name,
          isFullDay: Boolean(created.is_full_day),
          startTime: created.start_time ? String(created.start_time).slice(0, 5) : null,
          endTime: created.end_time ? String(created.end_time).slice(0, 5) : null,
          createdAt: created.created_at,
        },
      });
    }

    if (req.method === 'DELETE') {
      const id = String(query.id || '').trim();
      if (!UUID_REGEX.test(id)) {
        return sendJson(res, 400, { error: 'INVALID_HOLIDAY_ID', message: 'Valid holiday id UUID is required.' });
      }

      const { data: existing } = await supabaseAdmin
        .from('studio_holidays')
        .select('id, holiday_date, name')
        .eq('id', id)
        .maybeSingle();

      if (!existing) return sendJson(res, 404, { error: 'HOLIDAY_NOT_FOUND', message: 'Studio holiday not found.' });

      const { error: delErr } = await supabaseAdmin.from('studio_holidays').delete().eq('id', id);
      if (delErr) return sendJson(res, 500, { error: 'HOLIDAY_DELETE_FAILED', message: 'Could not delete studio holiday.' });

      await supabaseAdmin.from('audit_logs').insert({
        actor_id: auth.user.id,
        actor_role: auth.profile.role,
        action: 'admin.studio_holiday_deleted',
        entity_type: 'studio_holidays',
        entity_id: id,
        before_state: { holiday_date: existing.holiday_date, name: existing.name },
        after_state: null,
      });

      return sendJson(res, 200, { deleted: true, id });
    }

    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use GET, POST, or DELETE for holidays.' });
  }

  return sendJson(res, 400, {
    error: 'INVALID_RESOURCE',
    message: 'Specify ?resource=assignments|schedules|time-off|holidays.',
  });
}

export default async function handler(req, res) {
  return adminStaffOperationsHandler(req, res);
}
