// dhanish — 30-12-2026: Admin Order Management page (server-paginated, validated fulfillment status transitions, internal notes)

import React, { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
  Loader2,
  Save,
} from 'lucide-react';
import {
  fetchAdminOrderDetail,
  fetchAdminOrders,
  updateAdminOrder,
} from '../../services/orderService';
import { formatPaiseToInr } from '../../services/paymentService';
import { useToast } from '../../context/ToastContext';

const FULFILLMENT_OPTIONS = [
  { value: '', label: 'All Fulfillment' },
  { value: 'pending_payment', label: 'Pending Payment' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'in_production', label: 'In Production' },
  { value: 'packed', label: 'Packed' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

const PAYMENT_OPTIONS = [
  { value: '', label: 'All Payments' },
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'paid', label: 'Paid' },
  { value: 'failed', label: 'Failed' },
  { value: 'refund_pending', label: 'Refund Pending' },
  { value: 'partially_refunded', label: 'Partially Refunded' },
  { value: 'refunded', label: 'Refunded' },
];

function formatDateTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminOrders() {
  const { addToast } = useToast();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, totalCount: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [fulfillmentFilter, setFulfillmentFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');

  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Edit form inside drawer
  const [nextStatus, setNextStatus] = useState('');
  const [carrier, setCarrier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadOrders = useCallback(
    async (pageNum = 1) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetchAdminOrders({
          page: pageNum,
          pageSize: 20,
          paymentStatus: paymentFilter,
          fulfillmentStatus: fulfillmentFilter,
          q: appliedSearch,
        });
        setOrders(res.orders || []);
        setPagination(res.pagination || { page: pageNum, pageSize: 20, totalCount: 0, totalPages: 1 });
      } catch (err) {
        setError(err?.message || 'Unable to load orders.');
      } finally {
        setLoading(false);
      }
    },
    [paymentFilter, fulfillmentFilter, appliedSearch]
  );

  useEffect(() => {
    loadOrders(1);
  }, [loadOrders]);

  const openDetail = async (orderId) => {
    setSelectedId(orderId);
    setDetail(null);
    setDetailLoading(true);
    try {
      const data = await fetchAdminOrderDetail(orderId);
      setDetail(data);
      setNextStatus(data.fulfillmentStatus);
      setCarrier(data.carrier || '');
      setTrackingNumber(data.trackingNumber || '');
      setInternalNotes(data.internalNotes || '');
    } catch (err) {
      addToast(err?.message || 'Unable to load order details.', 'error');
      setSelectedId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!detail || saving) return;
    setSaving(true);
    try {
      await updateAdminOrder({
        orderId: detail.id,
        fulfillmentStatus: nextStatus,
        carrier,
        trackingNumber,
        internalNotes,
      });
      addToast(`Order #${detail.orderNumber} updated.`, 'success');
      await Promise.all([openDetail(detail.id), loadOrders(pagination.page)]);
    } catch (err) {
      addToast(err?.message || 'Failed to update order.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl text-[#1E1A1D]">Order Management</h1>
          <p className="text-xs text-[#7A7279] mt-1">
            Track fulfillment stages, shipping details, payment status, and internal studio notes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadOrders(pagination.page)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border border-[#F0E6E5] text-xs font-semibold text-[#1E1A1D] hover:border-[#8E3A59] transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#8E3A59] ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-3xl border border-[#F0E6E5] p-4 sm:p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedSearch(searchInput.trim());
          }}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs"
        >
          <div className="sm:col-span-5 relative">
            <Search className="w-3.5 h-3.5 text-[#A89FA4] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search order #, customer name or email..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] focus:outline-hidden focus:border-[#8E3A59]"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              value={fulfillmentFilter}
              onChange={(e) => setFulfillmentFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
            >
              {FULFILLMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
            >
              {PAYMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-1">
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#8E3A59] hover:bg-[#1E1A1D] text-white font-semibold cursor-pointer"
            >
              Go
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Orders Table */}
      <div className="bg-white rounded-3xl border border-[#F0E6E5] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F5] text-[#7A7279] border-b border-[#F0E6E5] uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3.5">Order #</th>
                <th className="px-4 py-3.5">Customer</th>
                <th className="px-4 py-3.5">Items / Total</th>
                <th className="px-4 py-3.5">Payment</th>
                <th className="px-4 py-3.5">Fulfillment</th>
                <th className="px-4 py-3.5">Created</th>
                <th className="px-4 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E6E5]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-[#7A7279]">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#8E3A59] mb-2" />
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-[#7A7279]">
                    <ClipboardList className="w-6 h-6 mx-auto text-[#D4C5C8] mb-2" />
                    No orders match the current filters.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#FAF7F5]/60 transition-colors">
                    <td className="px-4 py-3.5 font-semibold text-[#1E1A1D]">#{o.orderNumber}</td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#1E1A1D]">{o.customerName || '—'}</div>
                      <div className="text-[11px] text-[#7A7279]">{o.customerEmail || '—'}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#1E1A1D]">₹{formatPaiseToInr(o.totalPaise)}</div>
                      <div className="text-[10px] text-[#7A7279]">{o.itemCount} unit(s)</div>
                    </td>
                    <td className="px-4 py-3.5 capitalize font-medium text-[#1E1A1D]">
                      {o.paymentStatus.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full border border-[#F0E6E5] bg-[#FAF7F5] text-[10px] font-semibold capitalize">
                        {o.fulfillmentStatus.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-[#7A7279]">{formatDateTime(o.createdAt)}</td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(o.id)}
                        className="px-3 py-1.5 rounded-xl bg-[#FAF7F5] hover:bg-[#8E3A59] hover:text-white text-[#1E1A1D] font-semibold transition-colors cursor-pointer"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#F0E6E5] flex items-center justify-between text-xs text-[#7A7279]">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.totalCount} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => loadOrders(pagination.page - 1)}
              className="p-1.5 rounded-xl border border-[#F0E6E5] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => loadOrders(pagination.page + 1)}
              className="p-1.5 rounded-xl border border-[#F0E6E5] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Order Detail & Fulfillment Drawer */}
      {selectedId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-xl bg-white h-full overflow-y-auto p-6 space-y-6 shadow-2xl text-xs">
            <div className="flex items-center justify-between pb-4 border-b border-[#F0E6E5]">
              <div>
                <h2 className="font-serif text-xl text-[#1E1A1D]">
                  {detail ? `Order #${detail.orderNumber}` : 'Order Details'}
                </h2>
                <p className="text-[11px] text-[#7A7279] font-mono">{selectedId}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-xl hover:bg-[#FAF7F5] text-[#7A7279] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="py-16 text-center text-[#7A7279]">
                <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#8E3A59] mb-2" />
                Loading order...
              </div>
            ) : (
              <div className="space-y-6">
                {/* Customer & Shipping */}
                <div className="p-4 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5] space-y-1.5">
                  <div className="font-semibold text-[#1E1A1D]">
                    {detail.customer?.fullName || '—'} ({detail.customer?.email || '—'})
                  </div>
                  {detail.shippingAddress && (
                    <p className="text-[#6E6368]">
                      {detail.shippingAddress.street}, {detail.shippingAddress.city},{' '}
                      {detail.shippingAddress.state} - {detail.shippingAddress.postal_code}
                    </p>
                  )}
                  <div className="pt-1 flex flex-wrap gap-3 text-[11px]">
                    <span>
                      Payment: <strong className="capitalize">{detail.paymentStatus.replace(/_/g, ' ')}</strong>
                    </span>
                    <span>
                      Total: <strong>₹{formatPaiseToInr(detail.totalPaise)}</strong>
                    </span>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2">
                  <h3 className="font-semibold text-[#1E1A1D]">Items ({detail.items.length})</h3>
                  <div className="divide-y divide-[#F0E6E5] border border-[#F0E6E5] rounded-2xl px-4">
                    {detail.items.map((item) => (
                      <div key={item.id} className="py-2.5 flex justify-between items-center">
                        <div>
                          <div className="font-medium text-[#1E1A1D]">{item.productName}</div>
                          <div className="text-[11px] text-[#7A7279]">
                            Qty: {item.quantity} × ₹{formatPaiseToInr(item.unitPricePaise)}
                          </div>
                        </div>
                        <span className="font-semibold">₹{formatPaiseToInr(item.lineTotalPaise)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Status Transition & Notes Form */}
                <form
                  onSubmit={handleSave}
                  className="p-4 rounded-2xl border border-[#8E3A59]/30 bg-[#FAF7F5] space-y-3"
                >
                  <h3 className="font-semibold text-[#8E3A59]">Update Fulfillment &amp; Internal Notes</h3>

                  <div>
                    <label className="block text-[11px] font-medium text-[#1E1A1D] mb-1">
                      Fulfillment Status
                    </label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#F0E6E5]"
                    >
                      <option value={detail.fulfillmentStatus}>
                        {detail.fulfillmentStatus.replace(/_/g, ' ')} (Current)
                      </option>
                      {(detail.allowedNextStatuses || []).map((st) => (
                        <option key={st} value={st}>
                          {st.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#1E1A1D] mb-1">Carrier</label>
                      <input
                        type="text"
                        value={carrier}
                        onChange={(e) => setCarrier(e.target.value)}
                        placeholder="e.g. BlueDart"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#F0E6E5]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#1E1A1D] mb-1">
                        Tracking Number
                      </label>
                      <input
                        type="text"
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="AWB / Tracking #"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#F0E6E5]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#1E1A1D] mb-1">
                      Internal Studio Notes (Admin Only)
                    </label>
                    <textarea
                      rows={3}
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                      placeholder="Internal notes never shown to customers..."
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#F0E6E5]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 rounded-xl bg-[#1E1A1D] hover:bg-[#8E3A59] disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>{saving ? 'Saving...' : 'Save Order Changes'}</span>
                  </button>
                </form>

                {/* Payment & Refund Summary */}
                {detail.payment && (
                  <div className="p-4 rounded-2xl border border-[#F0E6E5] space-y-1.5">
                    <h3 className="font-semibold text-[#1E1A1D] mb-1">Payment &amp; Refunds</h3>
                    <div className="flex justify-between">
                      <span className="text-[#7A7279]">Razorpay Order</span>
                      <span className="font-mono text-[11px]">{detail.payment.razorpayOrderId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#7A7279]">Razorpay Payment</span>
                      <span className="font-mono text-[11px]">{detail.payment.razorpayPaymentId || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#7A7279]">Refunds Recorded</span>
                      <span>{detail.refunds?.length || 0}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
