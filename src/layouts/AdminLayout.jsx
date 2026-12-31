import React, { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../context/AdminAuthContext';
import {
  LayoutDashboard,
  Package,
  PlusCircle,
  Boxes,
  ClipboardList,
  CreditCard,
  Scissors,
  Users,
  LogOut,
  ExternalLink,
  Menu,
  X,
  ShieldCheck,
  Sparkles,
  Database,
  ChevronRight,
  UserCog,
} from 'lucide-react';
import { isSupabaseConfigured } from '../services/supabase';
import { MANAGER_PERMISSIONS } from '../utils/rbac';

export default function AdminLayout() {
  const { adminUser, hasPermission, isSuperAdmin, logout } = useAdminAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login');
  };

  // dhanish — 30-12-2026: Filter management sidebar links by authoritative Manager/Admin permissions
  const navLinks = [
    {
      name: 'Overview',
      path: '/admin',
      icon: LayoutDashboard,
      exact: true,
      permission: null,
    },
    {
      name: 'Products & Catalog',
      path: '/admin/products',
      icon: Package,
      permission: MANAGER_PERMISSIONS.MANAGE_PRODUCTS,
    },
    {
      name: 'Add New Product',
      path: '/admin/products/new',
      icon: PlusCircle,
      permission: MANAGER_PERMISSIONS.MANAGE_PRODUCTS,
    },
    {
      name: 'Inventory & Stock Audit',
      path: '/admin/inventory',
      icon: Boxes,
      permission: MANAGER_PERMISSIONS.MANAGE_INVENTORY,
    },
    {
      name: 'Orders',
      path: '/admin/orders',
      icon: ClipboardList,
      permission: MANAGER_PERMISSIONS.MANAGE_ORDERS,
    },
    {
      name: 'Payments & Refunds',
      path: '/admin/payments',
      icon: CreditCard,
      permission: MANAGER_PERMISSIONS.VIEW_PAYMENTS,
    },
    {
      name: 'Studio Services',
      path: '/admin/services',
      icon: Scissors,
      permission: MANAGER_PERMISSIONS.MANAGE_SERVICES,
    },
    {
      name: 'Staff & Schedules',
      path: '/admin/staff',
      icon: Users,
      permission: MANAGER_PERMISSIONS.MANAGE_STAFF_SCHEDULES,
    },
    ...(isSuperAdmin
      ? [
          {
            name: 'Role Management',
            path: '/admin/role-management',
            icon: UserCog,
            permission: null,
          },
        ]
      : []),
  ].filter((link) => !link.permission || hasPermission(link.permission));

  const isActiveLink = (link) => {
    if (link.exact) return location.pathname === link.path;
    return location.pathname.startsWith(link.path);
  };

  return (
    <div className="min-h-screen bg-[#FAF7F5] flex">
      {/* 1. DESKTOP SIDEBAR */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-[#F0E6E5] fixed inset-y-0 z-30">
        {/* Brand Header */}
        <div className="p-6 border-b border-[#F0E6E5] space-y-1">
          <Link to="/admin" className="block">
            <span className="font-serif text-lg tracking-tight text-[#1E1A1D] block">
              nails & lashes <span className="font-light italic text-[#8E3A59]">by neha</span>
            </span>
          </Link>
          <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-widest text-[#8E3A59]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Atelier Management</span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const active = isActiveLink(link);

            return (
              <Link
                key={link.path}
                to={link.path}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-[#8E3A59] text-white shadow-2xs'
                    : 'text-[#7A7279] hover:text-[#2C272E] hover:bg-[#FAF7F5]'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[#8E3A59]'}`} />
                <span>{link.name}</span>
              </Link>
            );
          })}

          <div className="pt-4 border-t border-[#F0E6E5] mt-4 space-y-1.5">
            <Link
              to="/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-medium text-[#7A7279] hover:text-[#2C272E] hover:bg-[#FAF7F5] transition-all"
            >
              <div className="flex items-center gap-2">
                <ExternalLink className="w-3.5 h-3.5 text-[#8E3A59]" />
                <span>View Storefront</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-[#A89FA4]" />
            </Link>
          </div>
        </nav>

        {/* Database Connection Pill */}
        <div className="p-4 border-t border-[#F0E6E5] space-y-3">
          <div className="p-2.5 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5] flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5 text-[#7A7279]">
              <Database className="w-3.5 h-3.5" />
              <span>Database:</span>
            </div>
            <span className={`font-semibold flex items-center gap-1.5 ${isSupabaseConfigured() ? 'text-emerald-700' : 'text-amber-700'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${isSupabaseConfigured() ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
              {isSupabaseConfigured() ? 'Supabase' : 'Sandbox'}
            </span>
          </div>

          {/* Admin Profile Chip */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#8E3A59] text-white flex items-center justify-center font-bold text-xs shrink-0">
                {adminUser?.fullName?.charAt(0) || 'N'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#2C272E] truncate">
                  {adminUser?.fullName || 'Administrator'}
                </p>
                <p className="text-[10px] text-[#8E3A59] font-medium capitalize">
                  {adminUser?.role?.replace('_', ' ') || 'Admin'}
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="p-1.5 rounded-xl text-[#7A7279] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* 2. MOBILE HEADER & DRAWER */}
      <div className="lg:hidden fixed top-0 inset-x-0 bg-white border-b border-[#F0E6E5] z-40 px-4 py-3 flex items-center justify-between">
        <Link to="/admin" className="block">
          <span className="font-serif text-base tracking-tight text-[#1E1A1D]">
            nails & lashes <span className="font-light italic text-[#8E3A59]">admin</span>
          </span>
        </Link>

        <button
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="p-2 rounded-xl text-[#2C272E] hover:bg-[#FAF7F5]"
        >
          {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-72 bg-white h-full p-6 flex flex-col justify-between shadow-xl">
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-[#F0E6E5] pb-4">
                <span className="font-serif text-lg text-[#1E1A1D]">Atelier Admin</span>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-1.5 rounded-xl text-gray-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="space-y-2">
                {navLinks.map((link) => {
                  const Icon = link.icon;
                  const active = isActiveLink(link);

                  return (
                    <Link
                      key={link.path}
                      to={link.path}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold ${
                        active ? 'bg-[#8E3A59] text-white' : 'text-[#7A7279] hover:bg-[#FAF7F5]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{link.name}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <button
              onClick={handleLogout}
              className="w-full py-2.5 rounded-2xl bg-red-50 text-red-700 text-xs font-bold flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. MAIN CONTENT WORKSPACE */}
      <main className="flex-1 lg:pl-64 flex flex-col min-h-screen pt-14 lg:pt-0">
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
