// dhanish — 30-12-2026: AdminAuthContext exposing authoritative RBAC role & granular permission helpers

import React, { createContext, useContext, useState, useCallback } from 'react';
import { useAuth } from './AuthContext';
import {
  ROLES,
  isAdminProfile,
  isManagementProfile,
  isSuperAdminProfile,
  profileHasPermission,
} from '../utils/rbac';

const AdminAuthContext = createContext(null);

export const AdminAuthProvider = ({ children }) => {
  const {
    profile,
    isAuthenticated,
    loading: authLoading,
    login: baseLogin,
    logout: baseLogout,
  } = useAuth();

  const [adminError, setAdminError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const isManagementUser = Boolean(isAuthenticated && isManagementProfile(profile));

  const adminUser =
    isManagementUser && profile
      ? {
          id: profile.id,
          email: profile.email,
          fullName: profile.full_name || 'Administrator',
          role: profile.role,
          permissions: Array.isArray(profile.permissions) ? profile.permissions : [],
          isActive: profile.is_active === true,
        }
      : null;

  const hasPermission = useCallback(
    (permission) => profileHasPermission(profile, permission),
    [profile]
  );

  const login = async (email, password) => {
    setAdminError(null);
    setSubmitting(true);

    try {
      const res = await baseLogin(email, password);
      if (!res.success) {
        setAdminError(res.error || 'Authentication failed.');
        return { success: false, error: res.error };
      }

      const loadedProfile = res.profile;
      if (!isManagementProfile(loadedProfile)) {
        await baseLogout();
        const msg = 'Access denied: This account does not have active management privileges.';
        setAdminError(msg);
        return { success: false, error: msg };
      }

      return {
        success: true,
        user: {
          id: loadedProfile.id,
          email: loadedProfile.email,
          fullName: loadedProfile.full_name || 'Administrator',
          role: loadedProfile.role,
          permissions: Array.isArray(loadedProfile.permissions) ? loadedProfile.permissions : [],
        },
      };
    } finally {
      setSubmitting(false);
    }
  };

  const logout = async () => {
    setAdminError(null);
    await baseLogout();
  };

  return (
    <AdminAuthContext.Provider
      value={{
        adminUser,
        isAdminAuthenticated: Boolean(isAuthenticated && adminUser),
        adminRole: adminUser?.role || null,
        permissions: adminUser?.permissions || [],
        isSuperAdmin: isSuperAdminProfile(profile),
        isAdmin: isAdminProfile(profile),
        isManager: Boolean(adminUser && adminUser.role === ROLES.MANAGER),
        hasPermission,
        loading: authLoading || submitting,
        authError: adminError,
        login,
        logout,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = () => {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
};
