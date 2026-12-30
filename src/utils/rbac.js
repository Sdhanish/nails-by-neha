// dhanish — 30-12-2026: Canonical RBAC roles & Manager permission constants matching Supabase public.validate_manager_permissions()

export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  MANAGER: 'manager',
  ADMIN: 'admin',
  SUPER_ADMIN: 'super_admin',
});

export const MANAGEMENT_ROLES = Object.freeze([
  ROLES.MANAGER,
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
]);

export const ADMIN_ROLES = Object.freeze([
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
]);

// Must stay strictly in sync with PostgreSQL public.validate_manager_permissions(JSONB)
export const MANAGER_PERMISSIONS = Object.freeze({
  MANAGE_PRODUCTS: 'manage_products',
  MANAGE_CATEGORIES: 'manage_categories',
  MANAGE_INVENTORY: 'manage_inventory',
  MANAGE_ORDERS: 'manage_orders',
  MANAGE_CUSTOM_REQUESTS: 'manage_custom_requests',
  MANAGE_SERVICES: 'manage_services',
  MANAGE_APPOINTMENTS: 'manage_appointments',
  MANAGE_STAFF_SCHEDULES: 'manage_staff_schedules',
  VIEW_CUSTOMERS: 'view_customers',
  VIEW_PAYMENTS: 'view_payments',
  VIEW_REPORTS: 'view_reports',
});

export const ALLOWED_MANAGER_PERMISSIONS = Object.freeze(Object.values(MANAGER_PERMISSIONS));

export function isActiveProfile(profile) {
  return Boolean(profile && profile.is_active === true);
}

export function isSuperAdminProfile(profile) {
  return isActiveProfile(profile) && profile.role === ROLES.SUPER_ADMIN;
}

export function isAdminProfile(profile) {
  return isActiveProfile(profile) && ADMIN_ROLES.includes(profile.role);
}

export function isManagementProfile(profile) {
  return isActiveProfile(profile) && MANAGEMENT_ROLES.includes(profile.role);
}

export function profileHasPermission(profile, permission) {
  if (!isActiveProfile(profile)) return false;
  if (isAdminProfile(profile)) return true;
  if (profile.role !== ROLES.MANAGER) return false;
  if (!permission || !ALLOWED_MANAGER_PERMISSIONS.includes(permission)) return false;
  return Array.isArray(profile.permissions) && profile.permissions.includes(permission);
}

export function validateManagerPermissionsList(permissions) {
  if (!Array.isArray(permissions)) return false;
  return permissions.every((perm) => typeof perm === 'string' && ALLOWED_MANAGER_PERMISSIONS.includes(perm));
}

export function validateRoleAssignment(actorProfile, targetUserId, { nextRole, nextPermissions, nextIsActive }) {
  if (!isSuperAdminProfile(actorProfile)) {
    return { allowed: false, reason: 'Only an active super_admin may modify roles, permissions, or account status.' };
  }

  if (nextRole !== undefined && !Object.values(ROLES).includes(nextRole)) {
    return { allowed: false, reason: 'Invalid role specified.' };
  }

  if (nextPermissions !== undefined && !validateManagerPermissionsList(nextPermissions)) {
    return { allowed: false, reason: 'One or more manager permissions are not in the allowed permission list.' };
  }

  if (actorProfile.id === targetUserId) {
    if ((nextRole !== undefined && nextRole !== ROLES.SUPER_ADMIN) || nextIsActive === false) {
      return { allowed: false, reason: 'A super_admin cannot demote or deactivate their own account.' };
    }
  }

  return { allowed: true, reason: null };
}
