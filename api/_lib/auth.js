// dhanish — 30-12-2026: Reusable server-side Supabase JWT & RBAC authorization middleware for Vercel /api/* endpoints

import { createClient } from '@supabase/supabase-js';
import { sendJson } from './gemini.js';
import {
  ALLOWED_MANAGER_PERMISSIONS,
  isActiveProfile,
  isAdminProfile,
  isSuperAdminProfile,
  profileHasPermission,
  validateRoleAssignment,
} from '../../src/utils/rbac.js';

function getServerSupabaseClient() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function extractBearerToken(req) {
  const header = req?.headers?.authorization || req?.headers?.Authorization || '';
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

/**
 * Verify Supabase Bearer JWT and load authoritative user_profiles row server-side.
 * Never trusts client-provided roles, permissions, or user IDs.
 */
export async function requireAuth(req, res, { supabaseAdmin = getServerSupabaseClient() } = {}) {
  if (!supabaseAdmin) {
    sendJson(res, 503, {
      error: 'AUTH_BACKEND_UNCONFIGURED',
      message: 'Server authentication service is not configured.',
    });
    return { ok: false, user: null, profile: null };
  }

  const token = extractBearerToken(req);
  if (!token) {
    sendJson(res, 401, { error: 'UNAUTHORIZED', message: 'Authentication required.' });
    return { ok: false, user: null, profile: null };
  }

  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData?.user) {
    sendJson(res, 401, { error: 'INVALID_SESSION', message: 'Session is invalid or expired. Please sign in again.' });
    return { ok: false, user: null, profile: null };
  }

  const { data: profile, error: profErr } = await supabaseAdmin
    .from('user_profiles')
    .select('id, email, full_name, role, permissions, is_active')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (profErr || !profile) {
    sendJson(res, 403, { error: 'PROFILE_NOT_FOUND', message: 'Account profile could not be verified.' });
    return { ok: false, user: null, profile: null };
  }

  if (!isActiveProfile(profile)) {
    sendJson(res, 403, { error: 'ACCOUNT_INACTIVE', message: 'This account is inactive. Contact studio support.' });
    return { ok: false, user: null, profile: null };
  }

  return { ok: true, user: userData.user, profile };
}

export async function requireRole(req, res, allowedRoles = [], options = {}) {
  const auth = await requireAuth(req, res, options);
  if (!auth.ok) return auth;

  if (!allowedRoles.includes(auth.profile.role)) {
    sendJson(res, 403, {
      error: 'FORBIDDEN_ROLE',
      message: 'You do not have sufficient role privileges for this operation.',
    });
    return { ok: false, user: auth.user, profile: auth.profile };
  }

  return auth;
}

export async function requirePermission(req, res, permission, options = {}) {
  const auth = await requireAuth(req, res, options);
  if (!auth.ok) return auth;

  if (!profileHasPermission(auth.profile, permission)) {
    sendJson(res, 403, {
      error: 'FORBIDDEN_PERMISSION',
      message: 'You do not have the required permission for this action.',
    });
    return { ok: false, user: auth.user, profile: auth.profile };
  }

  return auth;
}

export {
  ALLOWED_MANAGER_PERMISSIONS,
  isActiveProfile,
  isAdminProfile,
  isSuperAdminProfile,
  profileHasPermission,
  validateRoleAssignment,
};
