// dhanish — 30-12-2026: Real Supabase Registration UI with email confirmation handling

import React, { useState } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isManagementProfile } from '../utils/rbac';
import Breadcrumbs from '../components/common/Breadcrumbs';
import GoogleSignInButton from '../components/auth/GoogleSignInButton';
import { Sparkles, ArrowRight, AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';

export default function Register() {
  const { register, signInWithGoogle, isAuthenticated, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [localError, setLocalError] = useState(null);
  const [confirmationMsg, setConfirmationMsg] = useState(null);

  if (!authLoading && isAuthenticated) {
    return <Navigate to={isManagementProfile(profile) ? '/admin' : '/account'} replace />;
  }

  const handleGoogleSignUp = async () => {
    setLocalError(null);
    setIsGoogleLoading(true);
    const res = await signInWithGoogle('/login');
    if (!res.success) {
      setIsGoogleLoading(false);
      setLocalError(res.error || 'Google sign-in could not be started.');
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);
    setConfirmationMsg(null);

    if (!formData.name.trim() || !formData.email.trim() || !formData.password) {
      setLocalError('Please fill in your full name, email address, and password.');
      return;
    }

    if (formData.password.length < 6) {
      setLocalError('Password must be at least 6 characters long.');
      return;
    }

    setIsSubmitting(true);
    const res = await register(formData);
    setIsSubmitting(false);

    if (!res.success) {
      setLocalError(res.error || 'Could not create your account.');
      return;
    }

    if (res.requiresEmailConfirmation) {
      setConfirmationMsg(res.message);
      setFormData((prev) => ({ ...prev, password: '' }));
    } else {
      navigate('/account', { replace: true });
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 space-y-8">
      <Breadcrumbs items={[{ label: 'Create Account', path: '/register' }]} />

      <div className="bg-white rounded-3xl border border-[#EDE4E6] p-8 sm:p-10 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8EEF0] text-xs font-semibold uppercase tracking-wider text-[#C43B55] border border-[#EDE4E6]">
            <Sparkles className="w-3.5 h-3.5 text-[#E85D75]" /> Nails &amp; Lashes by Neha
          </span>
          <h1 className="font-serif text-3xl text-[#1E1A1D]">Create an Account</h1>
          <p className="text-xs text-[#6E6368]">
            Track orders, book nail &amp; lash appointments, and save your bespoke sizing profile.
          </p>
        </div>

        {localError && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-[#FFF1F2] border border-[#E85D75]/30 text-[#BE123C] text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{localError}</span>
          </div>
        )}

        {confirmationMsg ? (
          <div
            role="status"
            aria-live="polite"
            className="p-5 rounded-2xl bg-[#ECFDF5] border border-emerald-200 text-[#0F766E] text-xs space-y-3 text-center"
          >
            <CheckCircle2 className="w-7 h-7 mx-auto text-[#0F766E]" />
            <p className="font-semibold text-sm text-[#1E1A1D]">Check Your Inbox</p>
            <p className="leading-relaxed">{confirmationMsg}</p>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white font-semibold transition-colors"
            >
              <span>Go to Sign In</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs" noValidate>
            <div>
              <label htmlFor="register-name" className="block text-[#1E1A1D] font-medium mb-1">
                Full Name *
              </label>
              <input
                id="register-name"
                type="text"
                name="name"
                autoComplete="name"
                required
                value={formData.name}
                onChange={handleChange}
                placeholder="Rhea Kapoor"
                className="w-full px-4 py-3 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:border-[#E85D75] text-[#1E1A1D]"
              />
            </div>

            <div>
              <label htmlFor="register-email" className="block text-[#1E1A1D] font-medium mb-1">
                Email Address *
              </label>
              <input
                id="register-email"
                type="email"
                name="email"
                autoComplete="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="you@example.com"
                className="w-full px-4 py-3 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:border-[#E85D75] text-[#1E1A1D]"
              />
            </div>

            <div>
              <label htmlFor="register-phone" className="block text-[#1E1A1D] font-medium mb-1">
                Mobile Number (optional)
              </label>
              <input
                id="register-phone"
                type="tel"
                name="phone"
                autoComplete="tel"
                value={formData.phone}
                onChange={handleChange}
                placeholder="+91 98765 43210"
                className="w-full px-4 py-3 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:border-[#E85D75] text-[#1E1A1D]"
              />
            </div>

            <div>
              <label htmlFor="register-password" className="block text-[#1E1A1D] font-medium mb-1">
                Password * <span className="text-[#6E6368] font-normal">(min. 6 characters)</span>
              </label>
              <div className="relative">
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Create a secure password"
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
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <span>Create Account</span>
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
              onClick={handleGoogleSignUp}
              loading={isGoogleLoading}
              disabled={isSubmitting}
              label="Continue with Google"
            />
          </form>
        )}

        <div className="text-center text-xs text-[#6E6368] pt-2 border-t border-[#EDE4E6]">
          Already have an account?{' '}
          <Link to="/login" className="text-[#C43B55] font-semibold hover:underline">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
