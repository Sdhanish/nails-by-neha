import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { WishlistProvider } from './context/WishlistContext';
import { CartProvider } from './context/CartContext';
import { AuthProvider } from './context/AuthContext';
import { ProductProvider } from './context/ProductContext';
import { AdminAuthProvider } from './context/AdminAuthContext';
import ErrorBoundary from './components/common/ErrorBoundary';
import AppRoutes from './routes/AppRoutes';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        {/* dhanish — 30-12-2026: Single Supabase AuthProvider above AdminAuthProvider for unified session */}
        <AuthProvider>
          <AdminAuthProvider>
            <ProductProvider>
              <WishlistProvider>
                <CartProvider>
                  <ErrorBoundary>
                    <AppRoutes />
                  </ErrorBoundary>
                </CartProvider>
              </WishlistProvider>
            </ProductProvider>
          </AdminAuthProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
