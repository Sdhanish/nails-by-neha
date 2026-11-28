import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAdminAuth } from '../../context/AdminAuthContext';

export default function ProtectedAdminRoute({ children }) {
  const { isAdminAuthenticated, loading } = useAdminAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F5] flex flex-col items-center justify-center space-y-3">
        <div className="w-10 h-10 border-2 border-[#8E3A59] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-[#7A7279] tracking-wider uppercase font-semibold">
          Verifying Atelier Admin Authorization...
        </p>
      </div>
    );
  }

  if (!isAdminAuthenticated) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  return children;
}
