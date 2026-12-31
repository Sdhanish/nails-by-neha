// dhanish — 31-12-2026: Authenticated Admin Services Management API (GET, POST, PATCH, DELETE /api/admin/services)
// Enforces MANAGE_SERVICES RBAC server-side, validates INR paise pricing/duration/buffer/advance/slug/image,
// preserves historical appointments via safe archival, and logs mutations in public.audit_logs.

import { createClient } from '@supabase/supabase-js';
import { requirePermission } from '../_lib/auth.js';
import { checkRateLimit, readJsonBody, sendJson } from '../_lib/gemini.js';
import { MANAGER_PERMISSIONS } from '../../src/utils/rbac.js';

const MAX_BODY_BYTES = 16 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SERVICE_CATEGORIES = Object.freeze([
  'nail_extensions',
  'nail_art',
  'manicure',
  'lash_extensions',
  'lash_lift',
  'removal',
  'combo',
]);
const CATEGORY_SET = new Set(SERVICE_CATEGORIES);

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

function validateImageUrl(url) {
  if (url === undefined || url === null || url === '') return { ok: true, value: null };
  if (typeof url !== 'string') {
    return { ok: false, error: 'INVALID_IMAGE_URL', message: 'Image URL must be a string.' };
  }
  const trimmed = url.trim();
  if (trimmed.length > 500) {
    return { ok: false, error: 'INVALID_IMAGE_URL', message: 'Image URL is too long.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'INVALID_IMAGE_URL', message: 'Service image URL must use HTTPS.' };
    }
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false, error: 'INVALID_IMAGE_URL', message: 'Service image URL is not a valid HTTPS URL.' };
  }
}

function validateServicePayload(body, { isUpdate = false, existing = null } = {}) {
  const out = {};

  if (!isUpdate || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 120) {
      return { ok: false, error: 'INVALID_NAME', message: 'Service name must be 2–120 characters.' };
    }
    out.name = name;
  }

  if (!isUpdate || body.slug !== undefined) {
    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    if (!slug || slug.length > 120 || !SLUG_REGEX.test(slug)) {
      return {
        ok: false,
        error: 'INVALID_SLUG',
        message: 'Slug must be lowercase letters, numbers, and hyphens only (e.g. classic-manicure).',
      };
    }
    out.slug = slug;
  }

  if (!isUpdate || body.category !== undefined) {
    const category = typeof body.category === 'string' ? body.category.trim().toLowerCase() : '';
    if (!CATEGORY_SET.has(category)) {
      return { ok: false, error: 'INVALID_CATEGORY', message: 'Unsupported service category.' };
    }
    out.category = category;
  }

  if (body.shortDescription !== undefined) {
    out.short_description =
      typeof body.shortDescription === 'string' ? body.shortDescription.trim().slice(0, 240) || null : null;
  }

  if (body.description !== undefined) {
    out.description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 2000) || null : null;
  }

  if (!isUpdate || body.durationMinutes !== undefined) {
    const dur = Number(body.durationMinutes);
    if (!Number.isInteger(dur) || dur < 5 || dur > 480) {
      return {
        ok: false,
        error: 'INVALID_DURATION',
        message: 'Duration must be a whole number between 5 and 480 minutes.',
      };
    }
    out.duration_minutes = dur;
  }

  if (!isUpdate || body.bufferMinutes !== undefined) {
    const buf = body.bufferMinutes === undefined ? 15 : Number(body.bufferMinutes);
    if (!Number.isInteger(buf) || buf < 0 || buf > 120) {
      return {
        ok: false,
        error: 'INVALID_BUFFER',
        message: 'Buffer time must be a whole number between 0 and 120 minutes.',
      };
    }
    out.buffer_minutes = buf;
  }

  const effectivePricePaise =
    body.pricePaise !== undefined ? Number(body.pricePaise) : existing ? existing.price_paise : Number.NaN;

  if (!isUpdate || body.pricePaise !== undefined) {
    if (!Number.isSafeInteger(effectivePricePaise) || effectivePricePaise < 0 || effectivePricePaise > 100_000_000) {
      return {
        ok: false,
        error: 'INVALID_PRICE',
        message: 'Service price must be a non-negative integer in paise.',
      };
    }
    out.price_paise = effectivePricePaise;
  }

  const effectiveAdvancePaise =
    body.advancePaise !== undefined
      ? Number(body.advancePaise)
      : existing
        ? existing.advance_paise
        : 0;

  if (!isUpdate || body.advancePaise !== undefined || body.pricePaise !== undefined) {
    if (!Number.isSafeInteger(effectiveAdvancePaise) || effectiveAdvancePaise < 0) {
      return {
        ok: false,
        error: 'INVALID_ADVANCE_PAYMENT',
        message: 'Advance payment must be a non-negative integer in paise.',
      };
    }
    if (effectiveAdvancePaise > effectivePricePaise) {
      return {
        ok: false,
        error: 'ADVANCE_EXCEEDS_PRICE',
        message: 'Advance payment cannot exceed the service price.',
      };
    }
    if (!isUpdate || body.advancePaise !== undefined) {
      out.advance_paise = effectiveAdvancePaise;
    }
  }

  if (body.imageUrl !== undefined) {
    const imgCheck = validateImageUrl(body.imageUrl);
    if (!imgCheck.ok) return imgCheck;
    out.image_url = imgCheck.value;
  }

  if (body.isActive !== undefined) {
    out.is_active = Boolean(body.isActive);
  } else if (!isUpdate) {
    out.is_active = true;
  }

  if (body.displayOrder !== undefined) {
    const order = Number(body.displayOrder);
    if (!Number.isInteger(order) || order < 0 || order > 10000) {
      return { ok: false, error: 'INVALID_DISPLAY_ORDER', message: 'Display order must be 0–10000.' };
    }
    out.display_order = order;
  } else if (!isUpdate) {
    out.display_order = 0;
  }

  if (!isUpdate) {
    out.currency = 'INR';
  }

  return { ok: true, data: out };
}

function formatServiceRow(row, appointmentCount = 0) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    category: row.category,
    shortDescription: row.short_description || '',
    description: row.description || '',
    durationMinutes: row.duration_minutes,
    bufferMinutes: row.buffer_minutes,
    pricePaise: row.price_paise,
    advancePaise: row.advance_paise,
    currency: row.currency || 'INR',
    imageUrl: row.image_url || null,
    isActive: Boolean(row.is_active),
    displayOrder: row.display_order ?? 0,
    appointmentCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function adminServicesHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const permFn = deps.requirePermission || requirePermission;
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;

  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use GET, POST, PATCH, or DELETE.' });
  }

  const rl = rateLimitFn(req, { key: `admin-services-${req.method.toLowerCase()}`, limit: 60, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' });
  }

  const auth = await permFn(req, res, MANAGER_PERMISSIONS.MANAGE_SERVICES, { supabaseAdmin });
  if (!auth.ok) return;

  // =========================================================================
  // GET /api/admin/services — Paginated list with search, category & status
  // =========================================================================
  if (req.method === 'GET') {
    const query = parseQuery(req);
    const page = Math.max(1, Number.parseInt(String(query.page || '1'), 10) || 1);
    const pageSize = Math.min(50, Math.max(1, Number.parseInt(String(query.pageSize || '20'), 10) || 20));
    const category = typeof query.category === 'string' ? query.category.trim().toLowerCase() : '';
    const status = typeof query.status === 'string' ? query.status.trim().toLowerCase() : 'all';
    const search = typeof query.q === 'string' ? query.q.trim().slice(0, 80) : '';

    if (category && !CATEGORY_SET.has(category)) {
      return sendJson(res, 400, { error: 'INVALID_CATEGORY', message: 'Unsupported service category filter.' });
    }

    let listQuery = supabaseAdmin
      .from('services')
      .select(
        'id, name, slug, category, short_description, description, duration_minutes, buffer_minutes, price_paise, advance_paise, currency, image_url, is_active, display_order, created_at, updated_at',
        { count: 'exact' }
      );

    if (category) listQuery = listQuery.eq('category', category);
    if (status === 'active') listQuery = listQuery.eq('is_active', true);
    else if (status === 'inactive') listQuery = listQuery.eq('is_active', false);

    if (search) {
      const safeTerm = search.replace(/[,%()]/g, '');
      listQuery = listQuery.or(`name.ilike.%${safeTerm}%,slug.ilike.%${safeTerm}%`);
    }

    const fromIdx = (page - 1) * pageSize;
    const toIdx = fromIdx + pageSize - 1;

    const { data: rows, count, error: listErr } = await listQuery
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false })
      .range(fromIdx, toIdx);

    if (listErr) {
      return sendJson(res, 500, { error: 'SERVICES_LIST_FAILED', message: 'Unable to load services.' });
    }

    const serviceRows = rows || [];
    const serviceIds = serviceRows.map((s) => s.id);
    const apptCounts = new Map();

    if (serviceIds.length > 0) {
      const { data: appts } = await supabaseAdmin
        .from('appointments')
        .select('service_id')
        .in('service_id', serviceIds);
      for (const a of appts || []) {
        apptCounts.set(a.service_id, (apptCounts.get(a.service_id) || 0) + 1);
      }
    }

    const totalCount = typeof count === 'number' ? count : serviceRows.length;
    return sendJson(res, 200, {
      pagination: {
        page,
        pageSize,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
      },
      services: serviceRows.map((r) => formatServiceRow(r, apptCounts.get(r.id) || 0)),
    });
  }

  // =========================================================================
  // POST /api/admin/services — Create new studio service
  // =========================================================================
  if (req.method === 'POST') {
    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });

    const body = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : {};
    const check = validateServicePayload(body, { isUpdate: false });
    if (!check.ok) return sendJson(res, 400, { error: check.error, message: check.message });

    const { data: created, error: insErr } = await supabaseAdmin
      .from('services')
      .insert(check.data)
      .select(
        'id, name, slug, category, short_description, description, duration_minutes, buffer_minutes, price_paise, advance_paise, currency, image_url, is_active, display_order, created_at, updated_at'
      )
      .single();

    if (insErr || !created) {
      const isDup = insErr?.code === '23505' || String(insErr?.message || '').toLowerCase().includes('duplicate');
      return sendJson(res, isDup ? 409 : 500, {
        error: isDup ? 'DUPLICATE_SLUG' : 'SERVICE_CREATE_FAILED',
        message: isDup ? 'A service with this slug already exists.' : 'Could not create service.',
      });
    }

    await supabaseAdmin.from('audit_logs').insert({
      actor_id: auth.user.id,
      actor_role: auth.profile.role,
      action: 'admin.service_created',
      entity_type: 'services',
      entity_id: created.id,
      before_state: null,
      after_state: { name: created.name, slug: created.slug, price_paise: created.price_paise, is_active: created.is_active },
    });

    return sendJson(res, 201, { service: formatServiceRow(created, 0) });
  }

  // =========================================================================
  // PATCH /api/admin/services — Edit or activate/deactivate existing service
  // =========================================================================
  if (req.method === 'PATCH') {
    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });

    const body = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : {};
    const serviceId = typeof body.id === 'string' ? body.id.trim() : '';
    if (!UUID_REGEX.test(serviceId)) {
      return sendJson(res, 400, { error: 'INVALID_SERVICE_ID', message: 'A valid service id UUID is required.' });
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('services')
      .select(
        'id, name, slug, category, short_description, description, duration_minutes, buffer_minutes, price_paise, advance_paise, currency, image_url, is_active, display_order'
      )
      .eq('id', serviceId)
      .maybeSingle();

    if (fetchErr) return sendJson(res, 500, { error: 'SERVICE_LOOKUP_FAILED', message: 'Unable to load service.' });
    if (!existing) return sendJson(res, 404, { error: 'SERVICE_NOT_FOUND', message: 'Service not found.' });

    const check = validateServicePayload(body, { isUpdate: true, existing });
    if (!check.ok) return sendJson(res, 400, { error: check.error, message: check.message });

    if (Object.keys(check.data).length === 0) {
      return sendJson(res, 400, { error: 'NO_CHANGES', message: 'No valid fields provided to update.' });
    }

    const { data: updated, error: updErr } = await supabaseAdmin
      .from('services')
      .update(check.data)
      .eq('id', serviceId)
      .select(
        'id, name, slug, category, short_description, description, duration_minutes, buffer_minutes, price_paise, advance_paise, currency, image_url, is_active, display_order, created_at, updated_at'
      )
      .single();

    if (updErr || !updated) {
      const isDup = updErr?.code === '23505' || String(updErr?.message || '').toLowerCase().includes('duplicate');
      return sendJson(res, isDup ? 409 : 500, {
        error: isDup ? 'DUPLICATE_SLUG' : 'SERVICE_UPDATE_FAILED',
        message: isDup ? 'Another service already uses this slug.' : 'Could not update service.',
      });
    }

    await supabaseAdmin.from('audit_logs').insert({
      actor_id: auth.user.id,
      actor_role: auth.profile.role,
      action: 'admin.service_updated',
      entity_type: 'services',
      entity_id: updated.id,
      before_state: { name: existing.name, price_paise: existing.price_paise, is_active: existing.is_active },
      after_state: { name: updated.name, price_paise: updated.price_paise, is_active: updated.is_active },
    });

    return sendJson(res, 200, { service: formatServiceRow(updated) });
  }

  // =========================================================================
  // DELETE /api/admin/services?id=<uuid> — Safe archival (never deletes referenced services)
  // =========================================================================
  const query = parseQuery(req);
  const serviceId = typeof query.id === 'string' ? query.id.trim() : '';
  if (!UUID_REGEX.test(serviceId)) {
    return sendJson(res, 400, { error: 'INVALID_SERVICE_ID', message: 'A valid service id UUID is required.' });
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('services')
    .select('id, name, is_active')
    .eq('id', serviceId)
    .maybeSingle();

  if (fetchErr) return sendJson(res, 500, { error: 'SERVICE_LOOKUP_FAILED', message: 'Unable to load service.' });
  if (!existing) return sendJson(res, 404, { error: 'SERVICE_NOT_FOUND', message: 'Service not found.' });

  const { data: linkedAppts } = await supabaseAdmin
    .from('appointments')
    .select('id')
    .eq('service_id', serviceId)
    .limit(1);

  const hasAppointments = Boolean(linkedAppts && linkedAppts.length > 0);

  // Always safely archive (set is_active = false) to protect historical bookings & audit integrity
  const { error: archErr } = await supabaseAdmin
    .from('services')
    .update({ is_active: false })
    .eq('id', serviceId);

  if (archErr) {
    return sendJson(res, 500, { error: 'SERVICE_ARCHIVE_FAILED', message: 'Could not archive service.' });
  }

  await supabaseAdmin.from('audit_logs').insert({
    actor_id: auth.user.id,
    actor_role: auth.profile.role,
    action: 'admin.service_archived',
    entity_type: 'services',
    entity_id: serviceId,
    before_state: { is_active: existing.is_active },
    after_state: { is_active: false, has_appointments: hasAppointments },
  });

  return sendJson(res, 200, {
    archived: true,
    deleted: false,
    hasAppointments,
    message: hasAppointments
      ? 'Service is linked to historical appointments and was safely archived (deactivated) instead of deleted.'
      : 'Service has been safely archived and hidden from public booking.',
  });
}

export default async function handler(req, res) {
  return adminServicesHandler(req, res);
}
