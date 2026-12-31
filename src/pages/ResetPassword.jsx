// dhanish — 30-12-2026: Secure password setup & recovery page supporting both Supabase invitation and PASSWORD_RECOVERY flows

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isManagementProfile } from '../utils/rbac';
import Breadcrumbs from '../components/common/Breadcrumbs';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';

export default function ResetPassword() {
  const {
    updatePassword,
    isAuthenticated,
    isPasswordRecovery,
    isInviteSetup,
    authCallbackError,
    clearAuthCallbackError,
    profile,
    loading,
  } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [redirectLabel, setRedirectLabel] = useState('your account');

  // Require an active authenticated session (established by Supabase invite/recovery callback or existing login)
  const canUpdate = Boolean(isAuthenticated && !authCallbackError);
  const flowTitle = isInviteSetup
    ? 'Complete Account Setup'
    : isPasswordRecovery
    ? 'Reset Your Password'
    : 'Set New Password';
  const flowSubtitle = isInviteSetup
    ? 'Your invitation has been verified. Create a strong password to activate your Nails & Lashes by Neha account.'
    : 'Choose a strong new password for your Nails & Lashes by Neha account.';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    const res = await updatePassword(password);
    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error || 'Unable to update password.');
      return;
    }

    const verifiedProfile = res.profile || profile;
    const isManagement = isManagementProfile(verifiedProfile);
    const destination = isManagement ? '/admin' : '/account';
    setRedirectLabel(isManagement ? 'the management dashboard' : 'your account');
    setDone(true);

    setTimeout(() => navigate(destination, { replace: true }), 1400);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 space-y-8">
      <Breadcrumbs items={[{ label: isInviteSetup ? 'Account Setup' : 'Update Password', path: '/reset-password' }]} />

      <div className="bg-white rounded-3xl border border-[#EDE4E6] p-8 sm:p-10 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-[#F8EEF0] text-[#C43B55] flex items-center justify-center mx-auto">
            {isInviteSetup ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <h1 className="font-serif text-3xl text-[#1E1A1D]">{flowTitle}</h1>
          <p className="text-xs text-[#6E6368]">{flowSubtitle}</p>
        </div>

        {(error || authCallbackError) && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-[#FFF1F2] border border-[#E85D75]/30 text-[#BE123C] text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error || authCallbackError}</span>
          </div>
        )}

        {done ? (
          <div
            role="status"
            className="p-4 rounded-2xl bg-[#ECFDF5] border border-emerald-200 text-[#0F766E] text-xs text-center space-y-2"
          >
            <CheckCircle2 className="w-6 h-6 mx-auto" />
            <p className="font-semibold">
              Password saved! Redirecting to {redirectLabel}...
            </p>
          </div>
        ) : !loading && !canUpdate ? (
          <div className="text-center text-xs text-[#6E6368] space-y-3">
            <p>
              {authCallbackError
                ? 'Please request a fresh password reset link to continue.'
                : 'This invitation or password reset link is invalid, expired, or you are signed out.'}
            </p>
            <Link
              to="/login"
              onClick={() => clearAuthCallbackError?.()}
              className="inline-block px-5 py-2.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white font-semibold transition-colors"
            >
              Request a New Link
            </Link>
          </div>
        ) : loading ? (
          <div className="py-6 text-center text-xs text-[#6E6368] space-y-2">
            <div className="w-6 h-6 border-2 border-[#C43B55] border-t-transparent rounded-full animate-spin mx-auto" />
            <p>Verifying your secure session...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs" noValidate>
            <div>
              <label htmlFor="new-password" className="block text-[#1E1A1D] font-medium mb-1">
                New Password *
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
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

            <div>
              <label htmlFor="confirm-password" className="block text-[#1E1A1D] font-medium mb-1">
                Confirm New Password *
              </label>
              <input
                id="confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                className="w-full px-4 py-3 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:border-[#E85D75] text-[#1E1A1D]"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || loading}
              className="w-full py-3.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white font-semibold uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
