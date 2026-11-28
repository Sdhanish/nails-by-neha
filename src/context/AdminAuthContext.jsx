import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabase';

const AdminAuthContext = createContext(null);

const DEMO_ADMIN_KEY = 'nln_admin_auth_session_v2';

const DEFAULT_DEMO_ADMIN = {
  id: 'admin-neha-001',
  email: 'admin@nailsbyneha.com',
  fullName: 'Neha Sharma',
  role: 'super_admin',
  title: 'Atelier Founder & Master Stylist',
};

export const AdminAuthProvider = ({ children }) => {
  const [adminUser, setAdminUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  // Restore session on mount
  useEffect(() => {
    async function restoreSession() {
      setLoading(true);

      if (isSupabaseConfigured()) {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          if (sessionData?.session?.user) {
            const user = sessionData.session.user;

            // Verify admin profile in public.admin_profiles
            const { data: profile } = await supabase
              .from('admin_profiles')
              .select('*')
              .eq('id', user.id)
              .single();

            if (profile && profile.is_active) {
              setAdminUser({
                id: user.id,
                email: user.email,
                fullName: profile.full_name || 'Admin',
                role: profile.role || 'admin',
              });
              setLoading(false);
              return;
            }
          }
        } catch (err) {
          console.warn('[AdminAuth] Supabase session check error:', err);
        }
      }

      // Check local storage demo session
      try {
        const stored = localStorage.getItem(DEMO_ADMIN_KEY);
        if (stored) {
          setAdminUser(JSON.parse(stored));
        }
      } catch (err) {
        console.error('[AdminAuth] Local session restore error', err);
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
  }, []);

  /**
   * Admin Login
   */
  const login = async (email, password) => {
    setAuthError(null);
    setLoading(true);

    if (isSupabaseConfigured()) {
      try {
        const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (authErr) throw authErr;

        // Verify admin profile
        const { data: profile, error: profErr } = await supabase
          .from('admin_profiles')
          .select('*')
          .eq('id', authData.user.id)
          .single();

        if (profErr || !profile || !profile.is_active) {
          await supabase.auth.signOut();
          throw new Error('Access denied: This user account does not have administrator privileges.');
        }

        const userObj = {
          id: authData.user.id,
          email: authData.user.email,
          fullName: profile.full_name || 'Administrator',
          role: profile.role || 'admin',
        };

        setAdminUser(userObj);
        setLoading(false);
        return { success: true, user: userObj };
      } catch (err) {
        setLoading(false);
        setAuthError(err.message || 'Authentication failed');
        return { success: false, error: err.message };
      }
    }

    // Local Demo / Offline Admin Login
    // Allows testing the admin dashboard immediately
    if (
      email.toLowerCase().trim() === 'admin@nailsbyneha.com' &&
      password === 'Admin@Neha2026!'
    ) {
      const userObj = { ...DEFAULT_DEMO_ADMIN };
      setAdminUser(userObj);
      localStorage.setItem(DEMO_ADMIN_KEY, JSON.stringify(userObj));
      setLoading(false);
      return { success: true, user: userObj };
    } else {
      setLoading(false);
      const msg = 'Invalid credentials. Use admin@nailsbyneha.com / Admin@Neha2026!';
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  /**
   * Admin Logout
   */
  const logout = async () => {
    if (isSupabaseConfigured()) {
      try {
        await supabase.auth.signOut();
      } catch (err) {
        console.error('[AdminAuth] Sign out error:', err);
      }
    }
    setAdminUser(null);
    localStorage.removeItem(DEMO_ADMIN_KEY);
  };

  return (
    <AdminAuthContext.Provider
      value={{
        adminUser,
        isAdminAuthenticated: Boolean(adminUser),
        adminRole: adminUser?.role || null,
        loading,
        authError,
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
