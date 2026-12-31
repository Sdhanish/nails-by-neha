// dhanish — 31-12-2026: Authenticated Admin Staff Directory & Profile API (GET, POST, PATCH, DELETE /api/admin/staff)
// Uses exact deployed public.staff_members schema (nullable user_id preserved), enforces RBAC & safe archival, logs audit_logs.

import { createClient } from '@supabase/supabase-js';
import { isAdminProfile, requirePermission, requireRole } from '../_lib/auth.js';
import { checkRateLimit, readJsonBody, sendJson } from '../_lib/gemini.js';
import { ADMIN_ROLES, MANAGER_PERMISSIONS } from '../../src/utils/rbac.js';

const MAX_BODY_BYTES = 16 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function validateAvatarUrl(url) {
  if (url === undefined || url === null || url === '') return { ok: true, value: null };
  if (typeof url !== 'string') return { ok: false, error: 'INVALID_AVATAR_URL', message: 'Avatar URL must be a string.' };
  const trimmed = url.trim();
  if (trimmed.length > 500) return { ok: false, error: 'INVALID_AVATAR_URL', message: 'Avatar URL is too long.' };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'INVALID_AVATAR_URL', message: 'Avatar URL must use HTTPS.' };
    }
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false, error: 'INVALID_AVATAR_URL', message: 'Avatar URL must be a valid HTTPS URL.' };
  }
}

function validateStaffPayload(body, { isUpdate = false } = {}) {
  const out = {};

  if (!isUpdate || body.displayName !== undefined) {
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (displayName.length < 2 || displayName.length > 120) {
      return { ok: false, error: 'INVALID_DISPLAY_NAME', message: 'Staff display name must be 2–120 characters.' };
    }
    out.display_name = displayName;
  }

  if (body.specialty !== undefined) {
    out.specialty = typeof body.specialty === 'string' ? body.specialty.trim().slice(0, 160) || null : null;
  }

  if (body.bio !== undefined) {
    out.bio = typeof body.bio === 'string' ? body.bio.trim().slice(0, 1000) || null : null;
  }

  if (body.avatarUrl !== undefined) {
    const img = validateAvatarUrl(body.avatarUrl);
    if (!img.ok) return img;
    out.avatar_url = img.value;
  }

  if (body.isActive !== undefined) {
    out.is_active = Boolean(body.isActive);
  } else if (!isUpdate) {
    out.is_active = true;
  }

  // Optional link to an existing user_profiles row (never required; nullable user_id preserved)
  if (body.userId !== undefined) {
    if (body.userId === null || body.userId === '') {
      out.user_id = null;
    } else if (typeof body.userId === 'string' && UUID_REGEX.test(body.userId.trim())) {
      out.user_id = body.userId.trim();
    } else {
      return { ok: false, error: 'INVALID_USER_ID', message: 'Optional userId must be a valid UUID.' };
    }
  }

  return { ok: true, data: out };
}

function formatStaff(row, { assignedServiceCount = 0, appointmentCount = 0 } = {}) {
  return {
    id: row.id,
    displayName: row.display_name,
    specialty: row.specialty || '',
    bio: row.bio || '',
    avatarUrl: row.avatar_url || null,
    isActive: Boolean(row.is_active),
    hasLinkedAccount: Boolean(row.user_id),
    assignedServiceCount,
    appointmentCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function adminStaffHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const permFn = deps.requirePermission || requirePermission;
  const roleFn = deps.requireRole || requireRole;
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;

  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use GET, POST, PATCH, or DELETE.' });
  }

  const rl = rateLimitFn(req, { key: `admin-staff-${req.method.toLowerCase()}`, limit: 60, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' });
  }

  // =========================================================================
  // GET /api/admin/staff — Detail (?id=<uuid>) or Paginated Directory
  // =========================================================================
  if (req.method === 'GET') {
    const auth = await permFn(req, res, MANAGER_PERMISSIONS.MANAGE_STAFF_SCHEDULES, { supabaseAdmin });
    if (!auth.ok) return;

    const canManageStaffProfiles = isAdminProfile(auth.profile);
    const query = parseQuery(req);

    if (query.id) {
      const staffId = String(query.id).trim();
      if (!UUID_REGEX.test(staffId)) {
        return sendJson(res, 400, { error: 'INVALID_STAFF_ID', message: 'Invalid staff ID.' });
      }

      const { data: staff, error: staffErr } = await supabaseAdmin
        .from('staff_members')
        .select('id, user_id, display_name, specialty, bio, avatar_url, is_active, created_at, updated_at')
        .eq('id', staffId)
        .maybeSingle();

      if (staffErr) return sendJson(res, 500, { error: 'STAFF_LOOKUP_FAILED', message: 'Unable to load staff profile.' });
      if (!staff) return sendJson(res, 404, { error: 'STAFF_NOT_FOUND', message: 'Staff member not found.' });

      const [assignRes, schedRes, timeOffRes, servicesRes] = await Promise.all([
        supabaseAdmin.from('staff_services').select('service_id, created_at').eq('staff_id', staffId),
        supabaseAdmin
          .from('staff_schedules')
          .select('id, day_of_week, start_time, end_time, is_working')
          .eq('staff_id', staffId)
          .order('day_of_week', { ascending: true }),
        supabaseAdmin
          .from('staff_time_off')
          .select('id, start_at, end_at, reason, created_at')
          .eq('staff_id', staffId)
          .order('start_at', { ascending: false }),
        supabaseAdmin
          .from('services')
          .select('id, name, category, duration_minutes, price_paise, is_active')
          .order('display_order', { ascending: true }),
      ]);

      const assignedServiceIds = (assignRes.data || []).map((a) => a.service_id);

      return sendJson(res, 200, {
        canManageStaffProfiles,
        staff: {
          ...formatStaff(staff, { assignedServiceCount: assignedServiceIds.length }),
          assignedServiceIds,
          schedules: (schedRes.data || []).map((s) => ({
            id: s.id,
            dayOfWeek: s.day_of_week,
            startTime: String(s.start_time || '10:00').slice(0, 5),
            endTime: String(s.end_time || '19:00').slice(0, 5),
            isWorking: Boolean(s.is_working),
          })),
          timeOff: (timeOffRes.data || []).map((t) => ({
            id: t.id,
            startAt: t.start_at,
            endAt: t.end_at,
            reason: t.reason || '',
            createdAt: t.created_at,
          })),
        },
        availableServices: (servicesRes.data || []).map((svc) => ({
          id: svc.id,
          name: svc.name,
          category: svc.category,
          durationMinutes: svc.duration_minutes,
          pricePaise: svc.price_paise,
          isActive: Boolean(svc.is_active),
        })),
      });
    }

    const page = Math.max(1, Number.parseInt(String(query.page || '1'), 10) || 1);
    const pageSize = Math.min(50, Math.max(1, Number.parseInt(String(query.pageSize || '20'), 10) || 20));
    const status = typeof query.status === 'string' ? query.status.trim().toLowerCase() : 'all';
    const search = typeof query.q === 'string' ? query.q.trim().slice(0, 80) : '';

    let listQuery = supabaseAdmin
      .from('staff_members')
      .select('id, user_id, display_name, specialty, bio, avatar_url, is_active, created_at, updated_at', {
        count: 'exact',
      });

    if (status === 'active') listQuery = listQuery.eq('is_active', true);
    else if (status === 'inactive') listQuery = listQuery.eq('is_active', false);

    if (search) {
      const safeTerm = search.replace(/[,%()]/g, '');
      listQuery = listQuery.or(`display_name.ilike.%${safeTerm}%,specialty.ilike.%${safeTerm}%`);
    }

    const fromIdx = (page - 1) * pageSize;
    const toIdx = fromIdx + pageSize - 1;

    const { data: rows, count, error: listErr } = await listQuery
      .order('created_at', { ascending: false })
      .range(fromIdx, toIdx);

    if (listErr) return sendJson(res, 500, { error: 'STAFF_LIST_FAILED', message: 'Unable to load staff directory.' });

    const staffRows = rows || [];
    const staffIds = staffRows.map((s) => s.id);
    const svcCountByStaff = new Map();
    const apptCountByStaff = new Map();

    if (staffIds.length > 0) {
      const [assignRes, apptRes] = await Promise.all([
        supabaseAdmin.from('staff_services').select('staff_id').in('staff_id', staffIds),
        supabaseAdmin.from('appointments').select('staff_id').in('staff_id', staffIds),
      ]);
      for (const a of assignRes.data || []) {
        svcCountByStaff.set(a.staff_id, (svcCountByStaff.get(a.staff_id) || 0) + 1);
      }
      for (const ap of apptRes.data || []) {
        apptCountByStaff.set(ap.staff_id, (apptCountByStaff.get(ap.staff_id) || 0) + 1);
      }
    }

    const totalCount = typeof count === 'number' ? count : staffRows.length;
    return sendJson(res, 200, {
      canManageStaffProfiles,
      pagination: {
        page,
        pageSize,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
      },
      staff: staffRows.map((s) =>
        formatStaff(s, {
          assignedServiceCount: svcCountByStaff.get(s.id) || 0,
          appointmentCount: apptCountByStaff.get(s.id) || 0,
        })
      ),
    });
  }

  // Mutations on staff_members require Admin or Super Admin (matches RLS "Admins manage staff members")
  const auth = await roleFn(req, res, ADMIN_ROLES, { supabaseAdmin });
  if (!auth.ok) return;

  // =========================================================================
  // POST /api/admin/staff — Create staff member
  // =========================================================================
  if (req.method === 'POST') {
    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });

    const body = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : {};
    const check = validateStaffPayload(body, { isUpdate: false });
    if (!check.ok) return sendJson(res, 400, { error: check.error, message: check.message });

    const { data: created, error: insErr } = await supabaseAdmin
      .from('staff_members')
      .insert(check.data)
      .select('id, user_id, display_name, specialty, bio, avatar_url, is_active, created_at, updated_at')
      .single();

    if (insErr || !created) {
      const isDup = insErr?.code === '23505' || String(insErr?.message || '').toLowerCase().includes('duplicate');
      return sendJson(res, isDup ? 409 : 500, {
        error: isDup ? 'DUPLICATE_STAFF_ACCOUNT' : 'STAFF_CREATE_FAILED',
        message: isDup ? 'That user account is already linked to another staff profile.' : 'Could not create staff profile.',
      });
    }

    await supabaseAdmin.from('audit_logs').insert({
      actor_id: auth.user.id,
      actor_role: auth.profile.role,
      action: 'admin.staff_created',
      entity_type: 'staff_members',
      entity_id: created.id,
      before_state: null,
      after_state: { display_name: created.display_name, specialty: created.specialty, is_active: created.is_active },
    });

    return sendJson(res, 201, { staff: formatStaff(created) });
  }

  // =========================================================================
  // PATCH /api/admin/staff — Edit staff profile or toggle active status
  // =========================================================================
  if (req.method === 'PATCH') {
    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });

    const body = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : {};
    const staffId = typeof body.id === 'string' ? body.id.trim() : '';
    if (!UUID_REGEX.test(staffId)) {
      return sendJson(res, 400, { error: 'INVALID_STAFF_ID', message: 'A valid staff id UUID is required.' });
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('staff_members')
      .select('id, user_id, display_name, specialty, bio, avatar_url, is_active')
      .eq('id', staffId)
      .maybeSingle();

    if (fetchErr) return sendJson(res, 500, { error: 'STAFF_LOOKUP_FAILED', message: 'Unable to load staff member.' });
    if (!existing) return sendJson(res, 404, { error: 'STAFF_NOT_FOUND', message: 'Staff member not found.' });

    const check = validateStaffPayload(body, { isUpdate: true });
    if (!check.ok) return sendJson(res, 400, { error: check.error, message: check.message });
    if (Object.keys(check.data).length === 0) {
      return sendJson(res, 400, { error: 'NO_CHANGES', message: 'No valid fields provided to update.' });
    }

    const { data: updated, error: updErr } = await supabaseAdmin
      .from('staff_members')
      .update(check.data)
      .eq('id', staffId)
      .select('id, user_id, display_name, specialty, bio, avatar_url, is_active, created_at, updated_at')
      .single();

    if (updErr || !updated) {
      return sendJson(res, 500, { error: 'STAFF_UPDATE_FAILED', message: 'Could not update staff profile.' });
    }

    const action =
      existing.is_active !== updated.is_active
        ? updated.is_active
          ? 'admin.staff_reactivated'
          : 'admin.staff_archived'
        : 'admin.staff_updated';

    await supabaseAdmin.from('audit_logs').insert({
      actor_id: auth.user.id,
      actor_role: auth.profile.role,
      action,
      entity_type: 'staff_members',
      entity_id: updated.id,
      before_state: { display_name: existing.display_name, is_active: existing.is_active },
      after_state: { display_name: updated.display_name, is_active: updated.is_active },
    });

    return sendJson(res, 200, { staff: formatStaff(updated) });
  }

  // =========================================================================
  // DELETE /api/admin/staff?id=<uuid> — Safe archival (never deletes referenced staff)
  // =========================================================================
  const query = parseQuery(req);
  const staffId = typeof query.id === 'string' ? query.id.trim() : '';
  if (!UUID_REGEX.test(staffId)) {
    return sendJson(res, 400, { error: 'INVALID_STAFF_ID', message: 'A valid staff id UUID is required.' });
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('staff_members')
    .select('id, display_name, is_active')
    .eq('id', staffId)
    .maybeSingle();

  if (fetchErr) return sendJson(res, 500, { error: 'STAFF_LOOKUP_FAILED', message: 'Unable to load staff member.' });
  if (!existing) return sendJson(res, 404, { error: 'STAFF_NOT_FOUND', message: 'Staff member not found.' });

  const { data: linkedAppts } = await supabaseAdmin
    .from('appointments')
    .select('id')
    .eq('staff_id', staffId)
    .limit(1);

  const hasAppointments = Boolean(linkedAppts && linkedAppts.length > 0);

  const { error: archErr } = await supabaseAdmin
    .from('staff_members')
    .update({ is_active: false })
    .eq('id', staffId);

  if (archErr) return sendJson(res, 500, { error: 'STAFF_ARCHIVE_FAILED', message: 'Could not archive staff member.' });

  await supabaseAdmin.from('audit_logs').insert({
    actor_id: auth.user.id,
    actor_role: auth.profile.role,
    action: 'admin.staff_archived',
    entity_type: 'staff_members',
    entity_id: staffId,
    before_state: { is_active: existing.is_active },
    after_state: { is_active: false, has_appointments: hasAppointments },
  });

  return sendJson(res, 200, {
    archived: true,
    deleted: false,
    hasAppointments,
    message: hasAppointments
      ? 'Staff member has appointment history and was safely deactivated instead of deleted.'
      : 'Staff member has been safely archived.',
  });
}

export default async function handler(req, res) {
  return adminStaffHandler(req, res);
}
