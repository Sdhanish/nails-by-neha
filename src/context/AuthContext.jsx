// dhanish — 30-12-2026: Single source of truth for Supabase Auth sessions & public.user_profiles synchronization

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabase';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

const MANAGEMENT_ROLES = new Set(['manager', 'admin', 'super_admin']);

// dhanish — 30-12-2026: Inspect only non-sensitive callback intent parameters synchronously
// before Supabase clears the URL hash. Never reads, stores, or logs access_token/refresh_token.
export function parseAuthCallbackIntent(hash = '', search = '') {
  const hashParams = new URLSearchParams(String(hash).replace(/^#/, ''));
  const searchParams = new URLSearchParams(String(search).replace(/^\?/, ''));
  const type = (hashParams.get('type') || searchParams.get('type') || '').toLowerCase();
  const errorCode = hashParams.get('error_code') || searchParams.get('error_code') || '';
  const errorParam = hashParams.get('error') || searchParams.get('error') || '';
  const errorDesc = hashParams.get('error_description') || searchParams.get('error_description') || '';

  let callbackError = null;
  let oauthError = null;

  if (errorCode || errorParam) {
    const isOtpLinkError =
      errorCode === 'otp_expired' || type === 'invite' || type === 'recovery';

    if (isOtpLinkError) {
      callbackError =
        errorCode === 'otp_expired'
          ? 'This invitation or password reset link has expired or has already been used. Please request a new link.'
          : errorDesc || 'This authentication link is invalid or has expired.';
    } else {
      oauthError =
        errorParam === 'access_denied'
          ? 'Google sign-in was cancelled. You can try again or sign in with your email and password.'
          : errorDesc || 'Google sign-in could not be completed. Please try again.';
    }
  }

  return {
    isInvite: type === 'invite' && !callbackError && !oauthError,
    isRecovery: type === 'recovery' && !callbackError && !oauthError,
    callbackError,
    oauthError,
  };
}

const INITIAL_CALLBACK_INTENT =
  typeof window !== 'undefined'
    ? parseAuthCallbackIntent(window.location.hash, window.location.search)
    : { isInvite: false, isRecovery: false, callbackError: null, oauthError: null };

const mapAuthErrorMessage = (error, fallback = 'Authentication failed. Please try again.') => {
  const raw = (error?.message || '').toLowerCase();
  if (raw.includes('invalid login credentials')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (raw.includes('email not confirmed')) {
    return 'Please confirm your email address using the link sent to your inbox before signing in.';
  }
  if (raw.includes('already registered') || raw.includes('already exists')) {
    return 'An account with this email may already exist. Try signing in or resetting your password.';
  }
  if (raw.includes('rate limit') || raw.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (raw.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  if (raw.includes('provider is not enabled') || raw.includes('unsupported provider')) {
    return 'Google sign-in is not enabled yet in Supabase Authentication settings.';
  }
  return error?.message || fallback;
};

async function fetchUserProfileWithRetry(userId, retries = 3, delayMs = 350) {
  if (!supabase || !userId) return { profile: null, error: null };

  let lastError = null;
  for (let attempt = 0; attempt < retries; attempt += 1) {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, email, full_name, phone, avatar_url, role, permissions, is_active, created_at')
      .eq('id', userId)
      .maybeSingle();

    if (data) return { profile: data, error: null };
    if (error) lastError = error;

    if (attempt < retries - 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  return { profile: null, error: lastError };
}

export const AuthProvider = ({ children }) => {
  const { addToast } = useToast();

  const [session, setSession] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileMissing, setProfileMissing] = useState(false);
  const [isAccountInactive, setIsAccountInactive] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(INITIAL_CALLBACK_INTENT.isRecovery);
  const [isInviteSetup, setIsInviteSetup] = useState(INITIAL_CALLBACK_INTENT.isInvite);
  const [authCallbackError, setAuthCallbackError] = useState(INITIAL_CALLBACK_INTENT.callbackError);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(INITIAL_CALLBACK_INTENT.oauthError);

  // Guard against stale async profile responses overwriting a newer session
  const syncRequestIdRef = useRef(0);

  // Preserve existing local demo order helpers until Phase 08 DB checkout replaces them
  const [orders, setOrders] = useState(() => {
    try {
      const saved = localStorage.getItem('manimuse_orders_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('manimuse_orders_v1', JSON.stringify(orders));
    } catch {
      // ignore storage quota issues
    }
  }, [orders]);

  const syncSessionAndProfile = useCallback(async (nextSession, { retries = 3 } = {}) => {
    const requestId = ++syncRequestIdRef.current;

    if (!nextSession?.user) {
      if (requestId === syncRequestIdRef.current) {
        setSession(null);
        setAuthUser(null);
        setProfile(null);
        setProfileMissing(false);
        setIsAccountInactive(false);
        setLoading(false);
      }
      return { profile: null, inactive: false };
    }

    const { profile: fetchedProfile, error } = await fetchUserProfileWithRetry(
      nextSession.user.id,
      retries
    );

    if (requestId !== syncRequestIdRef.current) {
      return { profile: null, stale: true };
    }

    if (error) {
      setAuthError('Unable to load your account profile right now. Please try refreshing.');
    }

    if (fetchedProfile && fetchedProfile.is_active === false) {
      setSession(null);
      setAuthUser(null);
      setProfile(null);
      setProfileMissing(false);
      setIsAccountInactive(true);
      setAuthError('Your account is currently inactive. Please contact studio support.');
      setLoading(false);
      try {
        await supabase?.auth.signOut();
      } catch {
        // ignore signOut failure on already-invalid session
      }
      return { profile: null, inactive: true };
    }

    setSession(nextSession);
    setAuthUser(nextSession.user);
    setProfile(fetchedProfile);
    setProfileMissing(!fetchedProfile);
    setIsAccountInactive(false);
    setLoading(false);
    return { profile: fetchedProfile, inactive: false };
  }, []);

  // Single Supabase Auth session listener for the entire application
  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) {
      setLoading(false);
      return undefined;
    }

    let isMounted = true;

    // Clean any error hash/query from the URL bar without touching Supabase token handling
    if ((INITIAL_CALLBACK_INTENT.callbackError || INITIAL_CALLBACK_INTENT.oauthError) && typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname);
    }

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          setAuthError('Your previous session expired. Please sign in again.');
          syncSessionAndProfile(null);
          return;
        }
        syncSessionAndProfile(data?.session || null, { retries: 2 });
      })
      .catch(() => {
        if (isMounted) syncSessionAndProfile(null);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setIsInviteSetup(false);
        setAuthCallbackError(null);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
        setIsInviteSetup(false);
      }

      if (event === 'TOKEN_REFRESHED' && !nextSession) {
        setAuthError('Your session has expired. Please sign in again.');
      }

      // Defer DB fetch slightly outside the synchronous auth callback to avoid lock contention
      setTimeout(() => {
        if (isMounted) {
          syncSessionAndProfile(nextSession, { retries: event === 'SIGNED_IN' ? 4 : 2 });
        }
      }, 0);
    });

    return () => {
      isMounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, [syncSessionAndProfile]);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return null;
    const result = await syncSessionAndProfile(session, { retries: 2 });
    return result?.profile || null;
  }, [session, syncSessionAndProfile]);

  const login = async (email, password) => {
    setAuthError(null);
    setIsAccountInactive(false);

    if (!isSupabaseConfigured() || !supabase) {
      const msg = 'Authentication service is not configured in this environment.';
      setAuthError(msg);
      return { success: false, error: msg };
    }

    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      const msg = 'Please enter both email and password.';
      setAuthError(msg);
      return { success: false, error: msg };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      const msg = mapAuthErrorMessage(error);
      setAuthError(msg);
      return { success: false, error: msg };
    }

    const syncRes = await syncSessionAndProfile(data.session, { retries: 3 });
    if (syncRes?.inactive) {
      const msg = 'Your account is currently inactive. Please contact studio support.';
      return { success: false, error: msg };
    }

    addToast('Signed in successfully', 'success');
    return { success: true, session: data.session, profile: syncRes?.profile || null };
  };

  const register = async ({ name, email, phone, password }) => {
    setAuthError(null);
    setIsAccountInactive(false);

    if (!isSupabaseConfigured() || !supabase) {
      const msg = 'Authentication service is not configured in this environment.';
      setAuthError(msg);
      return { success: false, error: msg };
    }

    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanName = (name || '').trim();
    const cleanPhone = (phone || '').trim();

    if (!cleanName || !cleanEmail || !password) {
      const msg = 'Please fill in your name, email, and password.';
      setAuthError(msg);
      return { success: false, error: msg };
    }

    if (password.length < 6) {
      const msg = 'Password must be at least 6 characters long.';
      setAuthError(msg);
      return { success: false, error: msg };
    }

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          full_name: cleanName,
          phone: cleanPhone || undefined,
        },
      },
    });

    if (error) {
      const msg = mapAuthErrorMessage(error);
      setAuthError(msg);
      return { success: false, error: msg };
    }

    // Supabase returns empty identities array when an account already exists (anti-enumeration behavior)
    const isExistingAccount = Array.isArray(data?.user?.identities) && data.user.identities.length === 0;
    if (isExistingAccount) {
      const msg = 'If an account with this email is not already registered, a confirmation link has been sent. Otherwise, please sign in or reset your password.';
      return { success: true, requiresEmailConfirmation: true, message: msg };
    }

    if (data?.session) {
      await syncSessionAndProfile(data.session, { retries: 4 });
      addToast('Welcome to Nails & Lashes by Neha!', 'success');
      return { success: true, requiresEmailConfirmation: false };
    }

    return {
      success: true,
      requiresEmailConfirmation: true,
      message: 'Account created! Please check your email inbox to confirm your address before signing in.',
    };
  };

  const requestPasswordReset = async (email) => {
    setAuthError(null);
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, error: 'Authentication service is not configured.' };
    }

    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Please enter your email address.' };
    }

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) {
      const msg = mapAuthErrorMessage(error, 'Unable to send reset email right now.');
      return { success: false, error: msg };
    }

    // Generic response avoids enumerating registered email addresses
    return {
      success: true,
      message: 'If an account exists for that email, a password reset link has been sent.',
    };
  };

  const updatePassword = async (newPassword) => {
    setAuthError(null);
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, error: 'Authentication service is not configured.' };
    }
    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      const msg = mapAuthErrorMessage(error, 'Could not update password.');
      return { success: false, error: msg };
    }

    setIsPasswordRecovery(false);
    setIsInviteSetup(false);
    setAuthCallbackError(null);

    // Refresh & verify the authenticated session and user profile before redirecting
    let verifiedProfile = profile;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        const synced = await syncSessionAndProfile(sessionData.session, { retries: 3 });
        if (synced?.inactive) {
          return {
            success: false,
            error: 'Your password was updated, but your account is currently inactive.',
          };
        }
        verifiedProfile = synced?.profile || verifiedProfile;
      }
    } catch {
      // keep existing verified profile if session re-fetch transiently fails
    }

    addToast('Password updated successfully', 'success');
    return { success: true, profile: verifiedProfile };
  };

  // Google OAuth via Supabase Auth; routes through /login (or /admin/login) so role-aware redirects apply
  const signInWithGoogle = async (redirectPath = '/login') => {
    setAuthError(null);
    setIsAccountInactive(false);
    if (!isSupabaseConfigured() || !supabase) {
      const msg = 'Authentication service is not configured.';
      setAuthError(msg);
      return { success: false, error: msg };
    }

    const safePath = redirectPath.startsWith('/') ? redirectPath : '/login';
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}${safePath}`,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });

    if (error) {
      const msg = mapAuthErrorMessage(error, 'Google sign-in is not currently available.');
      setAuthError(msg);
      return { success: false, error: msg };
    }
    return { success: true };
  };

  const logout = async () => {
    setAuthError(null);
    setIsPasswordRecovery(false);
    setIsInviteSetup(false);
    setAuthCallbackError(null);
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // still clear local state below
      }
    }
    syncRequestIdRef.current += 1;
    setSession(null);
    setAuthUser(null);
    setProfile(null);
    setProfileMissing(false);
    setIsAccountInactive(false);
    addToast('Signed out', 'info');
  };

  // Legacy local order helpers preserved until Phase 08 checkout replaces them
  const placeOrder = (orderData) => {
    const orderId = `MM-${Math.floor(10000 + Math.random() * 90000)}`;
    const newOrder = {
      id: orderId,
      date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      status: 'Confirmed',
      statusStep: 1,
      carrier: 'BlueDart Express (Demo)',
      trackingNumber: `BD${Math.floor(10000000 + Math.random() * 90000000)}IN`,
      subtotal: orderData.subtotal,
      discount: orderData.discountAmount || 0,
      shipping: orderData.shippingFee || 0,
      total: orderData.total,
      paymentMethod: orderData.paymentMethod || 'Online UPI / Card (Demo)',
      shippingAddress: orderData.shippingAddress || {},
      items: orderData.items,
      timeline: [
        { step: 'Order Placed & Confirmed', time: 'Just now', completed: true },
        { step: 'Artisan Atelier Packaging', time: 'In progress', completed: false },
        { step: 'Carrier Dispatch', time: 'Expected tomorrow', completed: false },
        { step: 'Expected Delivery', time: 'In 2-3 business days', completed: false },
      ],
    };
    setOrders((prev) => [newOrder, ...prev]);
    return newOrder;
  };

  const getOrderById = (id) => orders.find((o) => o.id === id);

  // Normalized user object preserving existing consumer prop expectations (name, email, phone, role)
  const isAuthenticated = Boolean(session?.user && !isAccountInactive);
  const user = isAuthenticated
    ? {
        id: authUser.id,
        email: profile?.email || authUser.email || '',
        name: profile?.full_name || authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'Member',
        fullName: profile?.full_name || authUser.user_metadata?.full_name || '',
        phone: profile?.phone || authUser.phone || authUser.user_metadata?.phone || '',
        avatarUrl: profile?.avatar_url || null,
        role: profile?.role || 'customer',
        permissions: Array.isArray(profile?.permissions) ? profile.permissions : [],
        isActive: profile ? profile.is_active !== false : true,
        joinedDate: profile?.created_at
          ? new Date(profile.created_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
          : '',
      }
    : null;

  const isManagementUser = Boolean(
    isAuthenticated && profile && profile.is_active === true && MANAGEMENT_ROLES.has(profile.role)
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        authUser,
        profile,
        user,
        isAuthenticated,
        isManagementUser,
        profileMissing,
        isAccountInactive,
        isPasswordRecovery,
        isInviteSetup,
        authCallbackError,
        clearAuthCallbackError: () => setAuthCallbackError(null),
        loading,
        authError,
        setAuthError,
        login,
        register,
        logout,
        refreshProfile,
        requestPasswordReset,
        updatePassword,
        signInWithGoogle,
        orders,
        placeOrder,
        getOrderById,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
