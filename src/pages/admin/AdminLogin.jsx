// dhanish — 30-12-2026: Supabase-authenticated Management Login (hardcoded demo credentials removed)

import React, { useState } from 'react';
import { useNavigate, useLocation, Link, Navigate } from 'react-router-dom';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useAuth } from '../../context/AuthContext';
import GoogleSignInButton from '../../components/auth/GoogleSignInButton';
import { Lock, Mail, AlertCircle, ArrowRight, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { isSupabaseConfigured } from '../../services/supabase';

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isAdminAuthenticated, loading, authError } = useAdminAuth();
  const { signInWithGoogle, isAuthenticated: isBaseAuthenticated, authError: baseAuthError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [localError, setLocalError] = useState(null);

  const from = location.state?.from?.pathname || '/admin';

  if (!loading && isAdminAuthenticated) {
    return <Navigate to={from} replace />;
  }

  const unauthorizedAccountMessage =
    !loading && isBaseAuthenticated && !isAdminAuthenticated
      ? 'Access denied: The signed-in account does not have active management privileges.'
      : null;

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    setIsGoogleLoading(true);
    const res = await signInWithGoogle('/admin/login');
    if (!res.success) {
      setIsGoogleLoading(false);
      setLocalError(res.error || 'Google sign-in could not be started.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);

    if (!email.trim() || !password) {
      setLocalError('Please enter both email and password.');
      return;
    }

    const res = await login(email, password);
    if (res.success) {
      navigate(from, { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#FAF7F5] via-[#FFFDFD] to-[#F5ECE8] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-2">
        <Link to="/" className="inline-block group">
          <span className="font-serif text-2xl sm:text-3xl tracking-tight text-[#1E1A1D]">
            nails &amp; lashes <span className="font-light italic text-[#8E3A59]">by neha</span>
          </span>
        </Link>
        <div className="flex items-center justify-center gap-1.5 text-xs uppercase font-bold tracking-widest text-[#8E3A59]">
          <ShieldCheck className="w-4 h-4" />
          <span>Atelier Management Console</span>
        </div>
        <p className="text-xs text-[#7A7279]">
          Authorized studio administrators &amp; managers only
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 shadow-sm border border-[#F0E6E5] rounded-3xl sm:px-10 space-y-6">
          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5] text-[11px]">
            <span className="text-[#7A7279]">Auth Backend:</span>
            <span className={`font-semibold flex items-center gap-1.5 ${isSupabaseConfigured() ? 'text-emerald-700' : 'text-red-700'}`}>
              <span className={`w-2 h-2 rounded-full ${isSupabaseConfigured() ? 'bg-emerald-500' : 'bg-red-500'}`} />
              {isSupabaseConfigured() ? 'Supabase Auth Active' : 'Not Configured'}
            </span>
          </div>

          {(localError || authError || baseAuthError || unauthorizedAccountMessage) && (
            <div
              role="alert"
              className="p-3 rounded-2xl bg-[#FFF1F2] border border-[#E85D75]/30 text-[#BE123C] text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{localError || authError || baseAuthError || unauthorizedAccountMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold text-[#2C272E] mb-1">
                Work Email
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#A89FA4]">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@nailsbyneha.com"
                  required
                  className="block w-full pl-10 pr-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-2xl focus:border-[#8E3A59] focus:bg-white transition-all text-[#2C272E]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-[#2C272E] mb-1">
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#A89FA4]">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="block w-full pl-10 pr-10 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-2xl focus:border-[#8E3A59] focus:bg-white transition-all text-[#2C272E]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#7A7279] hover:text-[#2C272E] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || isGoogleLoading || !isSupabaseConfigured()}
              className="w-full py-3 px-4 rounded-2xl text-xs font-bold text-white bg-[#8E3A59] hover:bg-[#742E48] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <span>Sign In to Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-[#F0E6E5]" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-white px-3 text-[11px] text-[#7A7279] uppercase tracking-wider">or</span>
              </div>
            </div>

            <GoogleSignInButton
              onClick={handleGoogleSignIn}
              loading={isGoogleLoading}
              disabled={loading || !isSupabaseConfigured()}
              label="Sign in with Google"
              className="rounded-2xl"
            />
          </form>

          <div className="text-center pt-2 border-t border-[#F0E6E5]">
            <Link
              to="/"
              className="text-xs text-[#7A7279] hover:text-[#8E3A59] transition-colors inline-block"
            >
              ← Return to Customer Storefront
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
