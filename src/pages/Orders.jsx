// dhanish — 30-12-2026: Authenticated Customer Order History page backed by Supabase /api/orders

import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Breadcrumbs from '../components/common/Breadcrumbs';
import ImageWithFallback from '../components/common/ImageWithFallback';
import {
  Package,
  ChevronRight,
  ChevronLeft,
  Search,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { fetchCustomerOrders } from '../services/orderService';
import { formatPaiseToInr } from '../services/paymentService';

const STATUS_OPTIONS = [
  { value: '', label: 'All Orders' },
  { value: 'pending_payment', label: 'Pending Payment' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'in_production', label: 'In Production' },
  { value: 'packed', label: 'Packed' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

const BADGE_CLASSES = {
  delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  shipped: 'bg-sky-50 text-sky-700 border-sky-200',
  confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  in_production: 'bg-amber-50 text-amber-700 border-amber-200',
  packed: 'bg-purple-50 text-purple-700 border-purple-200',
  pending_payment: 'bg-slate-50 text-slate-700 border-slate-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

function formatDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, totalCount: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const loadOrders = useCallback(
    async (pageNum = 1) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetchCustomerOrders({
          page: pageNum,
          pageSize: 10,
          status: statusFilter,
          q: appliedSearch,
        });
        setOrders(res.orders || []);
        setPagination(res.pagination || { page: pageNum, pageSize: 10, totalCount: 0, totalPages: 1 });
      } catch (err) {
        setError(err?.message || 'Unable to load your orders right now.');
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, appliedSearch]
  );

  useEffect(() => {
    loadOrders(1);
  }, [loadOrders]);

  const handleSearch = (e) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <Breadcrumbs
        items={[
          { label: 'My Account', path: '/account' },
          { label: 'Order History', path: '/account/orders' },
        ]}
      />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-serif text-3xl sm:text-4xl text-[#1E1A1D]">
            Order History &amp; Tracking
          </h1>
          <p className="text-xs text-[#6E6368]">
            View your verified orders, payment details, refund status, and studio dispatch progress.
          </p>
        </div>
      </div>

      {/* Search & Filter */}
      <form
        onSubmit={handleSearch}
        className="bg-white rounded-2xl border border-[#EDE4E6] p-4 flex flex-col sm:flex-row gap-3 text-xs"
      >
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#A89FA4] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by order number (e.g. NBN-...)"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75]"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-[#1E1A1D] hover:bg-[#E85D75] text-white font-semibold transition-colors cursor-pointer"
        >
          Search
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl border border-[#EDE4E6] p-16 text-center space-y-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#E85D75] mx-auto" />
          <p className="text-xs text-[#6E6368]">Loading your orders...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#EDE4E6] p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-[#F8EEF0] text-[#E85D75] flex items-center justify-center mx-auto">
            <Package className="w-8 h-8 opacity-60" />
          </div>
          <h2 className="font-serif text-2xl text-[#1E1A1D]">No orders found</h2>
          <p className="text-xs text-[#6E6368] max-w-sm mx-auto">
            {appliedSearch || statusFilter
              ? 'No orders match your current search or filter.'
              : 'You have not placed any orders yet.'}
          </p>
          <Link
            to="/shop"
            className="px-6 py-2.5 rounded-full bg-[#1E1A1D] text-white text-xs font-semibold inline-block"
          >
            Explore The Gallery
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="bg-white rounded-3xl border border-[#EDE4E6] overflow-hidden shadow-xs hover:border-[#E85D75]/40 transition-colors"
            >
              {/* Order Header */}
              <div className="p-4 sm:p-6 bg-[#FAF7F5] border-b border-[#EDE4E6] flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex flex-wrap items-center gap-5">
                  <div>
                    <span className="text-[#6E6368] text-[11px] block">Order Placed</span>
                    <span className="font-medium text-[#1E1A1D]">{formatDate(order.createdAt)}</span>
                  </div>
                  <div>
                    <span className="text-[#6E6368] text-[11px] block">Order Number</span>
                    <span className="font-bold text-[#1E1A1D]">#{order.orderNumber}</span>
                  </div>
                  <div>
                    <span className="text-[#6E6368] text-[11px] block">Total</span>
                    <span className="font-bold text-[#E85D75]">
                      ₹{formatPaiseToInr(order.totalPaise)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6E6368] text-[11px] block">Payment</span>
                    <span className="font-semibold capitalize text-[#1E1A1D]">
                      {order.paymentStatus.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold border capitalize ${
                      BADGE_CLASSES[order.fulfillmentStatus] || 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {order.fulfillmentStatus.replace(/_/g, ' ')}
                  </span>
                  <Link
                    to={`/account/orders/${order.id}`}
                    className="px-4 py-2 rounded-full bg-[#1E1A1D] hover:bg-[#E85D75] text-white text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    <span>Details</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {/* Items Mini List */}
              <div className="p-4 sm:p-6 divide-y divide-[#EDE4E6]">
                {order.items.map((item) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-4">
                    <div className="w-14 h-16 rounded-xl overflow-hidden bg-[#F8EEF0] border border-[#EDE4E6] shrink-0">
                      <ImageWithFallback
                        src={item.imageUrl}
                        alt={item.productName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-medium text-xs sm:text-sm text-[#1E1A1D] truncate">
                        {item.productName}
                      </h4>
                      <p className="text-[11px] text-[#6E6368]">
                        Qty: {item.quantity} • {item.variantName || `${item.shape || 'Standard'} • Size: ${item.size || 'M'}`}
                      </p>
                    </div>
                    <span className="text-xs sm:text-sm font-semibold text-[#1E1A1D]">
                      ₹{formatPaiseToInr(item.lineTotalPaise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-[#6E6368]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.totalCount} orders)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => loadOrders(pagination.page - 1)}
                  className="p-2 rounded-xl border border-[#EDE4E6] bg-white disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages || loading}
                  onClick={() => loadOrders(pagination.page + 1)}
                  className="p-2 rounded-xl border border-[#EDE4E6] bg-white disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
