import React from 'react';
import { Routes, Route } from 'react-router-dom';
import StorefrontLayout from '../layouts/StorefrontLayout';
import AdminLayout from '../layouts/AdminLayout';
import ProtectedAdminRoute from '../components/admin/ProtectedAdminRoute';

import Home from '../pages/Home';
import Shop from '../pages/Shop';
import Category from '../pages/Category';
import ProductDetails from '../pages/ProductDetails';
import FindYourMatch from '../pages/FindYourMatch';
import Search from '../pages/Search';
import Cart from '../pages/Cart';
import Checkout from '../pages/Checkout';
import OrderConfirmation from '../pages/OrderConfirmation';
import Login from '../pages/Login';
import Register from '../pages/Register';
import Account from '../pages/Account';
import Orders from '../pages/Orders';
import OrderDetails from '../pages/OrderDetails';
import NotFound from '../pages/NotFound';

import AdminLogin from '../pages/admin/AdminLogin';
import AdminOverview from '../pages/admin/AdminOverview';
import AdminProductList from '../pages/admin/AdminProductList';
import AdminProductForm from '../pages/admin/AdminProductForm';
import AdminInventory from '../pages/admin/AdminInventory';

// Lazy-load AI Stylist to isolate 3D dependencies from core storefront bundle
const AiStylist = React.lazy(() => import('../pages/AiStylist'));

export default function AppRoutes() {
  return (
    <Routes>
      {/* 1. ADMIN ROUTES */}
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route
        path="/admin"
        element={
          <ProtectedAdminRoute>
            <AdminLayout />
          </ProtectedAdminRoute>
        }
      >
        <Route index element={<AdminOverview />} />
        <Route path="products" element={<AdminProductList />} />
        <Route path="products/new" element={<AdminProductForm />} />
        <Route path="products/edit/:id" element={<AdminProductForm />} />
        <Route path="inventory" element={<AdminInventory />} />
      </Route>

      {/* 2. CUSTOMER STOREFRONT ROUTES */}
      <Route path="/" element={<StorefrontLayout />}>
        <Route index element={<Home />} />
        <Route path="shop" element={<Shop />} />
        <Route path="category/:categorySlug" element={<Category />} />
        <Route path="product/:slug" element={<ProductDetails />} />
        <Route path="find-your-match" element={<FindYourMatch />} />
        <Route
          path="ai-stylist"
          element={
            <React.Suspense
              fallback={
                <div className="min-h-[60vh] flex items-center justify-center">
                  <div className="w-10 h-10 border-2 border-[#E85D75] border-t-transparent rounded-full animate-spin" />
                </div>
              }
            >
              <AiStylist />
            </React.Suspense>
          }
        />
        <Route path="search" element={<Search />} />
        <Route path="cart" element={<Cart />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="order-confirmation" element={<OrderConfirmation />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="account" element={<Account />} />
        <Route path="account/orders" element={<Orders />} />
        <Route path="account/orders/:id" element={<OrderDetails />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
