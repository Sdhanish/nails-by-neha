import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { WishlistProvider } from './context/WishlistContext';
import { CartProvider } from './context/CartContext';
import { AuthProvider } from './context/AuthContext';
import { ProductProvider } from './context/ProductContext';
import { AdminAuthProvider } from './context/AdminAuthContext';
import AppRoutes from './routes/AppRoutes';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AdminAuthProvider>
          <ProductProvider>
            <WishlistProvider>
              <CartProvider>
                <AuthProvider>
                  <AppRoutes />
                </AuthProvider>
              </CartProvider>
            </WishlistProvider>
          </ProductProvider>
        </AdminAuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
