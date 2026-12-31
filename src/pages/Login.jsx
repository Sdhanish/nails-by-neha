// dhanish — 30-12-2026: Real Supabase Email/Password Login & Password Reset UI

import React, { useState } from 'react';
import { Link, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isManagementProfile } from '../utils/rbac';
import Breadcrumbs from '../components/common/Breadcrumbs';
import GoogleSignInButton from '../components/auth/GoogleSignInButton';
import { Sparkles, ArrowRight, AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';

export default function Login() {
  const {
    login,
    signInWithGoogle,
    requestPasswordReset,
    isAuthenticated,
    profile,
    loading: authLoading,
    authError,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState('login'); // 'login' | 'forgot'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [localError, setLocalError] = useState(null);
  const [infoMessage, setInfoMessage] = useState(null);

  const requestedPath = location.state?.from?.pathname;
  const roleDefaultPath = isManagementProfile(profile) ? '/admin' : '/account';
  const redirectTo = requestedPath || roleDefaultPath;

  if (!authLoading && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    setInfoMessage(null);
    setIsGoogleLoading(true);
    const res = await signInWithGoogle('/login');
    if (!res.success) {
      setIsGoogleLoading(false);
      setLocalError(res.error || 'Google sign-in could not be started.');
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);

    if (!email.trim() || !password) {
      setLocalError('Please enter both your email address and password.');
      return;
    }

    setIsSubmitting(true);
    const res = await login(email, password);
    setIsSubmitting(false);

    if (res.success) {
      const target = requestedPath || (isManagementProfile(res.profile) ? '/admin' : '/account');
      navigate(target, { replace: true });
    } else {
      setLocalError(res.error || 'Unable to sign in.');
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);

    if (!email.trim()) {
      setLocalError('Please enter your email address to receive a reset link.');
      return;
    }

    setIsSubmitting(true);
    const res = await requestPasswordReset(email);
    setIsSubmitting(false);

    if (res.success) {
      setInfoMessage(res.message);
    } else {
      setLocalError(res.error || 'Unable to send reset email.');
    }
  };

  const displayError = localError || authError;

  return (
    <div className="max-w-md mx-auto px-4 py-12 space-y-8">
      <Breadcrumbs items={[{ label: mode === 'login' ? 'Sign In' : 'Reset Password', path: '/login' }]} />

      <div className="bg-white rounded-3xl border border-[#EDE4E6] p-8 sm:p-10 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8EEF0] text-xs font-semibold uppercase tracking-wider text-[#C43B55] border border-[#EDE4E6]">
            <Sparkles className="w-3.5 h-3.5 text-[#E85D75]" /> Nails &amp; Lashes by Neha
          </span>
          <h1 className="font-serif text-3xl text-[#1E1A1D]">
            {mode === 'login' ? 'Welcome Back' : 'Reset Your Password'}
          </h1>
          <p className="text-xs text-[#6E6368]">
            {mode === 'login'
              ? 'Sign in to track orders, manage appointments, and access your saved nail profile.'
              : 'Enter your email address and we will send you a secure password reset link.'}
          </p>
        </div>

        {displayError && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-[#FFF1F2] border border-[#E85D75]/30 text-[#BE123C] text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{displayError}</span>
          </div>
        )}

        {infoMessage && (
          <div
            role="status"
            aria-live="polite"
            className="p-3.5 rounded-2xl bg-[#ECFDF5] border border-emerald-200 text-[#0F766E] text-xs flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{infoMessage}</span>
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4 text-xs" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-[#1E1A1D] font-medium mb-1">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-4 py-3 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:border-[#E85D75] text-[#1E1A1D]"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label htmlFor="login-password" className="text-[#1E1A1D] font-medium">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setLocalError(null);
                    setInfoMessage(null);
                  }}
                  className="text-[#6E6368] hover:text-[#C43B55] cursor-pointer font-medium"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-4 py-3 pr-11 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:border-[#E85D75] text-[#1E1A1D]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 px-3.5 flex items-center text-[#6E6368] hover:text-[#1E1A1D] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || isGoogleLoading}
              className="w-full py-3.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white font-semibold uppercase tracking-wider transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Signing In...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-[#EDE4E6]" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-white px-3 text-[11px] text-[#6E6368] uppercase tracking-wider">or</span>
              </div>
            </div>

            <GoogleSignInButton
              onClick={handleGoogleSignIn}
              loading={isGoogleLoading}
              disabled={isSubmitting}
              label="Continue with Google"
            />
          </form>
        ) : (
          <form onSubmit={handleResetSubmit} className="space-y-4 text-xs" noValidate>
            <div>
              <label htmlFor="reset-email" className="block text-[#1E1A1D] font-medium mb-1">
                Account Email Address
              </label>
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-4 py-3 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:border-[#E85D75] text-[#1E1A1D]"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white font-semibold uppercase tracking-wider transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Sending Link...</span>
                </>
              ) : (
                <span>Send Reset Link</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('login');
                setLocalError(null);
                setInfoMessage(null);
              }}
              className="w-full text-center text-xs text-[#6E6368] hover:text-[#1E1A1D] cursor-pointer pt-1"
            >
              ← Back to Sign In
            </button>
          </form>
        )}

        <div className="text-center text-xs text-[#6E6368] pt-2 border-t border-[#EDE4E6]">
          Don&apos;t have an account yet?{' '}
          <Link to="/register" className="text-[#C43B55] font-semibold hover:underline">
            Create an Account
          </Link>
        </div>
      </div>
    </div>
  );
}
