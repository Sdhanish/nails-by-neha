// dhanish — 30-12-2026: Super Admin role & Manager permission management service backed by Supabase RLS & triggers

import { supabase, isSupabaseConfigured } from './supabase';
import { ROLES, validateRoleAssignment } from '../utils/rbac';

export const PERMISSION_METADATA = [
  { key: 'manage_products', label: 'Manage Products', description: 'Create, edit, publish, and archive press-on nail products.' },
  { key: 'manage_categories', label: 'Manage Categories & Collections', description: 'Manage storefront categories and curated collections.' },
  { key: 'manage_inventory', label: 'Manage Inventory', description: 'Adjust stock levels and view inventory movement history.' },
  { key: 'manage_orders', label: 'Manage Orders', description: 'View orders and update fulfillment/tracking status.' },
  { key: 'manage_custom_requests', label: 'Manage Custom Requests', description: 'Review custom press-on requests and send quotations.' },
  { key: 'manage_services', label: 'Manage Services', description: 'Create and update nail & lash studio service listings.' },
  { key: 'manage_appointments', label: 'Manage Appointments', description: 'View, confirm, reschedule, or cancel studio bookings.' },
  { key: 'manage_staff_schedules', label: 'Manage Staff Schedules', description: 'Update artist working hours and time-off blocks.' },
  { key: 'view_customers', label: 'View Customers', description: 'Read-only access to customer directory and profiles.' },
  { key: 'view_payments', label: 'View Payments', description: 'Read-only access to payment and refund ledgers.' },
  { key: 'view_reports', label: 'View Reports', description: 'Access operational sales and booking summaries.' },
];

export async function listUserProfiles({ search = '', roleFilter = 'all', statusFilter = 'all' } = {}) {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase is not configured in this environment.');
  }

  let query = supabase
    .from('user_profiles')
    .select('id, email, full_name, phone, avatar_url, role, permissions, is_active, created_at, updated_at')
    .order('created_at', { ascending: false });

  if (roleFilter && roleFilter !== 'all') {
    query = query.eq('role', roleFilter);
  }
  if (statusFilter === 'active') {
    query = query.eq('is_active', true);
  } else if (statusFilter === 'inactive') {
    query = query.eq('is_active', false);
  }
  if (search && search.trim()) {
    const clean = search.trim().replace(/[,%()]/g, '');
    if (clean) {
      query = query.or(`email.ilike.%${clean}%,full_name.ilike.%${clean}%`);
    }
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message || 'Unable to load user profiles.');
  }
  return data || [];
}

/**
 * Update a user's role, Manager permissions, and active status.
 * Authoritative enforcement is performed in PostgreSQL via RLS (is_super_admin)
 * and trg_guard_user_profile_privileges (which also writes to public.audit_logs).
 */
export async function updateUserRoleAndPermissions({
  actorProfile,
  targetUserId,
  nextRole,
  nextPermissions,
  nextIsActive,
}) {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase is not configured in this environment.');
  }

  const sanitizedPermissions = nextRole === ROLES.MANAGER ? (Array.isArray(nextPermissions) ? nextPermissions : []) : [];

  const check = validateRoleAssignment(actorProfile, targetUserId, {
    nextRole,
    nextPermissions: sanitizedPermissions,
    nextIsActive,
  });
  if (!check.allowed) {
    throw new Error(check.reason);
  }

  const { data, error } = await supabase
    .from('user_profiles')
    .update({
      role: nextRole,
      permissions: sanitizedPermissions,
      is_active: Boolean(nextIsActive),
    })
    .eq('id', targetUserId)
    .select('id, email, full_name, phone, avatar_url, role, permissions, is_active, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(error.message || 'Role update was rejected by database security policy.');
  }
  return data;
}

export async function listRoleAuditLogs(limit = 50) {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase is not configured in this environment.');
  }

  const { data, error } = await supabase
    .from('audit_logs')
    .select('id, actor_id, actor_role, action, entity_type, entity_id, before_state, after_state, created_at')
    .eq('entity_type', 'user_profiles')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(error.message || 'Unable to load role audit history.');
  }
  return data || [];
}
