// dhanish — 30-12-2026: Management route guard enforcing role & granular Manager permissions with clear 403 UI

import React from 'react';
import { Navigate, useLocation, Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedAdminRoute({
  children,
  allowedRoles = null,
  requiredPermission = null,
}) {
  const { isAdminAuthenticated, adminRole, hasPermission, loading } = useAdminAuth();
  const { isAuthenticated, isAccountInactive } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        className="min-h-screen bg-[#FAF7F5] flex flex-col items-center justify-center space-y-3"
        role="status"
        aria-live="polite"
      >
        <div className="w-10 h-10 border-2 border-[#8E3A59] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-[#7A7279] tracking-wider uppercase font-semibold">
          Verifying Atelier Management Authorization...
        </p>
      </div>
    );
  }

  // Unauthenticated or deactivated account -> send to management login preserving destination
  if (!isAuthenticated || isAccountInactive) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  // Authenticated customer trying to access /admin -> clear 403 screen (never leak management UI)
  if (!isAdminAuthenticated) {
    return (
      <div className="min-h-screen bg-[#FAF7F5] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-[#EDE4E6] rounded-3xl p-8 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF1F2] text-[#BE123C] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-2xl text-[#1E1A1D]">Access Restricted</h1>
          <p className="text-xs text-[#6E6368] leading-relaxed">
            Your account does not have studio management privileges. Please return to the customer storefront or sign in with an authorized staff account.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              to="/"
              className="px-5 py-2.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Storefront</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Role or granular Manager permission check
  const roleDenied = Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(adminRole);
  const permissionDenied = Boolean(requiredPermission && !hasPermission(requiredPermission));

  if (roleDenied || permissionDenied) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white border border-[#EDE4E6] rounded-3xl p-8 text-center space-y-4 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] text-[#B45309] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="font-serif text-2xl text-[#1E1A1D]">Permission Required</h2>
        <p className="text-xs text-[#6E6368] leading-relaxed">
          Your current role (<span className="font-semibold text-[#1E1A1D]">{adminRole}</span>) does not include permission to access this management section. Contact a Super Admin if you need access.
        </p>
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#8E3A59] hover:bg-[#742E48] text-white text-xs font-semibold transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Overview</span>
        </Link>
      </div>
    );
  }

  return children;
}
