// dhanish — 30-12-2026: Customer route guard preserving requested location & blocking unauthenticated/inactive access

import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import RouteLoadingFallback from '../common/RouteLoadingFallback';

export default function ProtectedCustomerRoute({ children }) {
  const { isAuthenticated, isAccountInactive, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <RouteLoadingFallback label="Verifying your session..." />;
  }

  if (!isAuthenticated || isAccountInactive) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
