import React, { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import StorefrontLayout from '../layouts/StorefrontLayout';
import ProtectedAdminRoute from '../components/admin/ProtectedAdminRoute';
import ProtectedCustomerRoute from '../components/auth/ProtectedCustomerRoute';
import RouteLoadingFallback from '../components/common/RouteLoadingFallback';
import { useAuth } from '../context/AuthContext';
import { MANAGER_PERMISSIONS, ROLES } from '../utils/rbac';

// Keep Home eager for fast initial LCP
import Home from '../pages/Home';
import NotFound from '../pages/NotFound';

// dhanish — 30-12-2026: Lazy-load secondary storefront, customer, admin, and 3D AI routes for optimal bundle splitting
const Shop = lazy(() => import('../pages/Shop'));
const Category = lazy(() => import('../pages/Category'));
const Collections = lazy(() => import('../pages/Collections'));
const CustomOrder = lazy(() => import('../pages/CustomOrder'));
const About = lazy(() => import('../pages/About'));
const Contact = lazy(() => import('../pages/Contact'));
const PolicyPage = lazy(() => import('../pages/PolicyPage'));
const ProductDetails = lazy(() => import('../pages/ProductDetails'));
const FindYourMatch = lazy(() => import('../pages/FindYourMatch'));
const Search = lazy(() => import('../pages/Search'));
const Cart = lazy(() => import('../pages/Cart'));
const Checkout = lazy(() => import('../pages/Checkout'));
const OrderConfirmation = lazy(() => import('../pages/OrderConfirmation'));
const Login = lazy(() => import('../pages/Login'));
const Register = lazy(() => import('../pages/Register'));
const ResetPassword = lazy(() => import('../pages/ResetPassword'));
const Account = lazy(() => import('../pages/Account'));
const Orders = lazy(() => import('../pages/Orders'));
const OrderDetails = lazy(() => import('../pages/OrderDetails'));
const AiStylist = lazy(() => import('../pages/AiStylist'));

const AdminLayout = lazy(() => import('../layouts/AdminLayout'));
const AdminLogin = lazy(() => import('../pages/admin/AdminLogin'));
const AdminOverview = lazy(() => import('../pages/admin/AdminOverview'));
const AdminProductList = lazy(() => import('../pages/admin/AdminProductList'));
const AdminProductForm = lazy(() => import('../pages/admin/AdminProductForm'));
const AdminInventory = lazy(() => import('../pages/admin/AdminInventory'));
const AdminOrders = lazy(() => import('../pages/admin/AdminOrders'));
const AdminPayments = lazy(() => import('../pages/admin/AdminPayments'));
const AdminServices = lazy(() => import('../pages/admin/AdminServices'));
const AdminStaff = lazy(() => import('../pages/admin/AdminStaff'));
const AdminRoleManagement = lazy(() => import('../pages/admin/AdminRoleManagement'));

/**
 * Planned Route Architecture (Phases 06–16, implemented incrementally — no empty placeholders):
 * Public:     /collections, /services, /book, /custom-order, /gallery, /about, /contact, /bundles, /policies/:type
 * Customer:   /account/profile, /account/addresses, /account/bookings (canonical), /account/custom-requests, /account/custom-requests/:id, /account/payments, /account/notifications
 * Management: /admin/categories, /admin/orders, /admin/custom-requests, /admin/services, /admin/appointments, /admin/staff, /admin/customers, /admin/payments, /admin/reports, /admin/permissions, /admin/settings
 */
// dhanish — 30-12-2026: Route Supabase invite, password recovery, and expired-link callbacks to /reset-password
function AuthCallbackRedirect() {
  const { isInviteSetup, isPasswordRecovery, authCallbackError } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if ((isInviteSetup || isPasswordRecovery || authCallbackError) && location.pathname !== '/reset-password') {
      navigate('/reset-password', { replace: true });
    }
  }, [isInviteSetup, isPasswordRecovery, authCallbackError, location.pathname, navigate]);

  return null;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <AuthCallbackRedirect />
      <Routes>
        {/* 1. MANAGEMENT ROUTES (Lazy-loaded & Protected) */}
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
          <Route
            path="products"
            element={
              <ProtectedAdminRoute requiredPermission={MANAGER_PERMISSIONS.MANAGE_PRODUCTS}>
                <AdminProductList />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="products/new"
            element={
              <ProtectedAdminRoute requiredPermission={MANAGER_PERMISSIONS.MANAGE_PRODUCTS}>
                <AdminProductForm />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="products/edit/:id"
            element={
              <ProtectedAdminRoute requiredPermission={MANAGER_PERMISSIONS.MANAGE_PRODUCTS}>
                <AdminProductForm />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="inventory"
            element={
              <ProtectedAdminRoute requiredPermission={MANAGER_PERMISSIONS.MANAGE_INVENTORY}>
                <AdminInventory />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="orders"
            element={
              <ProtectedAdminRoute requiredPermission={MANAGER_PERMISSIONS.MANAGE_ORDERS}>
                <AdminOrders />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="payments"
            element={
              <ProtectedAdminRoute requiredPermission={MANAGER_PERMISSIONS.VIEW_PAYMENTS}>
                <AdminPayments />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="services"
            element={
              <ProtectedAdminRoute requiredPermission={MANAGER_PERMISSIONS.MANAGE_SERVICES}>
                <AdminServices />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="staff"
            element={
              <ProtectedAdminRoute requiredPermission={MANAGER_PERMISSIONS.MANAGE_STAFF_SCHEDULES}>
                <AdminStaff />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="role-management"
            element={
              <ProtectedAdminRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                <AdminRoleManagement />
              </ProtectedAdminRoute>
            }
          />
        </Route>

        {/* 2. PUBLIC STOREFRONT & CUSTOMER ROUTES */}
        <Route path="/" element={<StorefrontLayout />}>
          <Route index element={<Home />} />
          <Route path="shop" element={<Shop />} />
          <Route path="category/:categorySlug" element={<Category />} />
          <Route path="collections" element={<Collections />} />
          <Route path="custom-order" element={<CustomOrder />} />
          <Route path="about" element={<About />} />
          <Route path="contact" element={<Contact />} />
          <Route path="policies/:type" element={<PolicyPage />} />
          <Route path="product/:slug" element={<ProductDetails />} />
          <Route path="find-your-match" element={<FindYourMatch />} />
          <Route path="ai-stylist" element={<AiStylist />} />
          <Route path="search" element={<Search />} />
          <Route path="cart" element={<Cart />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="order-confirmation" element={<OrderConfirmation />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route
            path="account"
            element={
              <ProtectedCustomerRoute>
                <Account />
              </ProtectedCustomerRoute>
            }
          />
          <Route
            path="account/orders"
            element={
              <ProtectedCustomerRoute>
                <Orders />
              </ProtectedCustomerRoute>
            }
          />
          <Route
            path="account/orders/:id"
            element={
              <ProtectedCustomerRoute>
                <OrderDetails />
              </ProtectedCustomerRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
